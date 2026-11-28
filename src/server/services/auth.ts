import type { User } from "@prisma/client";
import { getDb } from "@/server/db";
import { mailer } from "@/server/mailer";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { AuthError } from "@/server/auth/permissions";
import {
  clearSessionCookie,
  createSession,
  getCurrentSession,
  readSessionToken,
  revokeOtherSessions,
  revokeSessionToken,
} from "@/server/auth/session";
import { consumeAuthToken, createAuthToken } from "@/server/auth/tokens";
import { logAudit } from "@/server/auth/audit";
import type { SignupInput } from "@/server/auth/validation";

/**
 * Auth service (M1, FR-AUTH-1..11).
 *
 * All account flows live here, behind the lazy `getDb()` handle: with
 * no database connected, reads resolve to "signed out" and mutations
 * throw AuthError(UNAVAILABLE) — pages still render.
 *
 * Credential failures are deliberately generic ("Invalid email or
 * password.") for unknown emails, wrong passwords AND suspended /
 * deactivated accounts alike, so the response never reveals whether an
 * account exists or why it was rejected.
 */

const INVALID_CREDENTIALS = "Invalid email or password.";
const UNAVAILABLE = "Accounts are unavailable until a database is connected.";

function requireDb() {
  const db = getDb();
  if (!db) {
    throw new AuthError("UNAVAILABLE", UNAVAILABLE);
  }
  return db;
}

/**
 * Customer signup (TRACK.md visitor flow step 6): creates the account
 * with an argon2id password hash and sends an email-verification link.
 * Ordering is NOT blocked by an unverified email — verification is a
 * trust signal shown on the account page, not a gate.
 */
export async function signupCustomer(
  input: SignupInput,
): Promise<{ user: User }> {
  const db = requireDb();
  const email = input.email.toLowerCase();

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    throw new AuthError(
      "EMAIL_TAKEN",
      "An account with this email already exists. Try signing in instead.",
    );
  }

  const user = await db.user.create({
    data: {
      name: input.name,
      email,
      mobile: input.mobile,
      passwordHash: await hashPassword(input.password),
      role: "customer",
      status: "active",
    },
  });

  const rawToken = await createAuthToken(user.id, "email_verify");
  await mailer.sendEmailVerification(user.email, rawToken);
  await logAudit({
    actorId: user.id,
    action: "customer.signup",
    entity: "user",
    entityId: user.id,
    newValue: { email: user.email, role: user.role },
  });
  return { user };
}

export interface LoginResult {
  user: User;
  /** True when the user must change their password before continuing. */
  mustChangePassword: boolean;
}

/**
 * Verify credentials and open a session. On success the session cookie
 * is set (see session.ts) and `lastLoginAt` is stamped.
 */
export async function login(
  email: string,
  password: string,
): Promise<LoginResult> {
  const db = requireDb();
  const user = await db.user.findUnique({
    where: { email: email.toLowerCase() },
  });

  if (!user || !user.passwordHash) {
    throw new AuthError("INVALID_CREDENTIALS", INVALID_CREDENTIALS);
  }
  const passwordOk = await verifyPassword(user.passwordHash, password);
  if (!passwordOk || user.status !== "active") {
    throw new AuthError("INVALID_CREDENTIALS", INVALID_CREDENTIALS);
  }

  await db.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });
  await createSession(user.id);
  return { user, mustChangePassword: user.mustChangePassword };
}

/** Revoke the current session and clear its cookie. Safe when signed out. */
export async function logout(): Promise<void> {
  const token = await readSessionToken();
  if (token) {
    await revokeSessionToken(token);
  }
  await clearSessionCookie();
}

/**
 * Change the signed-in user's password: verifies the current password,
 * stores the new argon2id hash, clears `mustChangePassword`, and
 * revokes every OTHER session (the current one stays signed in).
 */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const db = requireDb();
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || !user.passwordHash) {
    throw new AuthError("INVALID_CREDENTIALS", INVALID_CREDENTIALS);
  }
  const currentOk = await verifyPassword(user.passwordHash, currentPassword);
  if (!currentOk) {
    throw new AuthError(
      "INVALID_CREDENTIALS",
      "Your current password is incorrect.",
    );
  }

  await db.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(newPassword),
      mustChangePassword: false,
    },
  });

  const current = await getCurrentSession();
  await revokeOtherSessions(
    user.id,
    current?.user.id === user.id ? current.sessionId : undefined,
  );
  await logAudit({
    actorId: user.id,
    action: "user.change_password",
    entity: "user",
    entityId: user.id,
  });
}

/**
 * Consume an email-verification token and stamp `emailVerifiedAt`.
 * Returns true when the token was valid. Safe to call repeatedly —
 * already-used or expired tokens simply return false.
 */
export async function verifyEmail(rawToken: string): Promise<boolean> {
  const db = getDb();
  if (!db) {
    return false;
  }
  const userId = await consumeAuthToken(rawToken, "email_verify");
  if (!userId) {
    return false;
  }
  try {
    await db.user.update({
      where: { id: userId },
      data: { emailVerifiedAt: new Date() },
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Request a password reset email (2026-11-29). Deliberately silent
 * about whether the account exists: known, active accounts get a
 * single use token (1 hour) emailed through the mailer; anything else
 * simply returns, so the form can never be used to probe which
 * emails are registered.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const db = getDb();
  if (!db) {
    return;
  }
  const user = await db.user.findUnique({
    where: { email: email.toLowerCase() },
  });
  if (!user || user.status !== "active" || !user.passwordHash) {
    return;
  }
  const rawToken = await createAuthToken(user.id, "password_reset");
  await mailer.sendPasswordReset(user.email, rawToken);
}

/**
 * Complete a password reset from the emailed link: consumes the
 * token, stores the new argon2id hash, clears any forced change
 * flag, and revokes EVERY session for the account (anyone signed in
 * anywhere is signed out). Returns false for an invalid, used or
 * expired link.
 */
export async function resetPassword(
  rawToken: string,
  newPassword: string,
): Promise<boolean> {
  const db = getDb();
  if (!db) {
    return false;
  }
  const userId = await consumeAuthToken(rawToken, "password_reset");
  if (!userId) {
    return false;
  }
  try {
    await db.user.update({
      where: { id: userId },
      data: {
        passwordHash: await hashPassword(newPassword),
        mustChangePassword: false,
      },
    });
  } catch {
    return false;
  }
  await revokeOtherSessions(userId);
  await logAudit({
    actorId: userId,
    action: "user.reset_password",
    entity: "user",
    entityId: userId,
  });
  return true;
}
