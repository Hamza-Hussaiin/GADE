import type { User } from "@prisma/client";
import { after } from "next/server";
import { getDb } from "@/server/db";
import { mailer } from "@/server/mailer";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { AuthError } from "@/server/auth/permissions";
import {
  clearSessionCookie,
  createSession,
  readSessionToken,
  revokeOtherSessions,
  revokeSessionToken,
} from "@/server/auth/session";
import { consumeAuthToken, createAuthToken } from "@/server/auth/tokens";
import { decryptSecret, encryptSecret } from "@/server/auth/secret-box";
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

/**
 * A real argon2id hash of a throwaway password (audit MIN-03). Login
 * verifies against it when the account does not exist, so unknown-email
 * and wrong-password attempts cost the same time.
 */
const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$ZNE+rDfN9yxhQ55iE+QcNA$v3MBAckrlQHf32gf/Gl71KgTVqNPIeJw1Ajmo5JZjTA";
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

  // The verification email must never decide whether the account
  // exists (QA pass 2026-11-29): when Resend rejects the send (for
  // example test mode refusing a non-owner address), the old code
  // threw AFTER the user row was created, so signup showed an error
  // while the account silently existed, and retrying only said the
  // email was taken. The account is created regardless; the user can
  // resend the link from their account page.
  const rawToken = await createAuthToken(user.id, "email_verify");
  let verificationSent = true;
  try {
    await mailer.sendEmailVerification(user.email, rawToken);
  } catch (error) {
    verificationSent = false;
    console.error(
      `[auth] verification email failed for ${user.email}:`,
      error instanceof Error ? error.message : error,
    );
  }
  await logAudit({
    actorId: user.id,
    action: "customer.signup",
    entity: "user",
    entityId: user.id,
    newValue: { email: user.email, role: user.role, verificationSent },
  });
  return { user };
}

export interface LoginResult {
  user: User;
  /** True when the user must change their password before continuing. */
  mustChangePassword: boolean;
}

/**
 * Verify email + password only (no session). Shared by login() and
 * the two-factor login flow, which must not open a session until the
 * second factor checks out. Stamps `lastLoginAt` on success.
 */
export async function verifyCredentials(
  email: string,
  password: string,
): Promise<User> {
  const db = requireDb();
  const user = await db.user.findUnique({
    where: { email: email.toLowerCase() },
  });

  if (!user || !user.passwordHash) {
    // Timing parity (audit MIN-03): pay the same argon2id verify a real
    // account would, so response timing does not reveal account existence.
    await verifyPassword(DUMMY_PASSWORD_HASH, password);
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
  return user;
}

/**
 * Verify credentials and open a session. On success the session cookie
 * is set (see session.ts) and `lastLoginAt` is stamped.
 */
export async function login(
  email: string,
  password: string,
): Promise<LoginResult> {
  const user = await verifyCredentials(email, password);
  await createSession(user.id);
  return { user, mustChangePassword: user.mustChangePassword };
}

/** Fetch a user by id (null when missing or no database). */
export async function getUserById(userId: string) {
  const db = getDb();
  if (!db) return null;
  return db.user.findUnique({ where: { id: userId } });
}

/* ------------------------- TOTP two-factor (FR-AUTH-9) ------------------------ */

import {
  generateRecoveryCode,
  generateTotpSecret,
  normalizeRecoveryCode,
  otpauthUrl,
  verifyTotp,
  matchTotpCounter,
} from "@/server/auth/totp";
import { hashToken } from "@/server/auth/session";

/** Begin enrolment: store a fresh secret (not yet enabled). */
export async function startTotpEnrolment(
  userId: string,
): Promise<{ secret: string; otpauthUrl: string }> {
  const db = requireDb();
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) throw new AuthError("UNAUTHENTICATED", "Sign in first.");
  const secret = generateTotpSecret();
  await db.user.update({
    where: { id: userId },
    // Stored encrypted (secret-box): the plaintext seed leaves only
    // in this response, for the owner's authenticator app.
    data: { totpSecret: encryptSecret(secret), totpEnabled: false, totpRecoveryCodes: [] },
  });
  return { secret, otpauthUrl: otpauthUrl(secret, user.email) };
}

/**
 * Confirm enrolment with a code from the authenticator app. On
 * success two-factor turns on and 8 recovery codes are generated;
 * the plain codes are returned ONCE (only their hashes are stored).
 */
export async function confirmTotpEnrolment(
  userId: string,
  code: string,
): Promise<string[]> {
  const db = requireDb();
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user?.totpSecret) {
    throw new AuthError("VALIDATION", "Start two-factor setup first.");
  }
  if (!verifyTotp(decryptSecret(user.totpSecret) ?? "", code)) {
    throw new AuthError(
      "VALIDATION",
      "That code did not match. Check the app and try again.",
    );
  }
  const codes = Array.from({ length: 8 }, () => generateRecoveryCode());
  await db.user.update({
    where: { id: userId },
    data: {
      totpEnabled: true,
      totpRecoveryCodes: codes.map((code) =>
        hashToken(normalizeRecoveryCode(code)),
      ),
    },
  });
  await logAudit({
    actorId: userId,
    action: "auth.totp_enabled",
    entity: "user",
    entityId: userId,
  });
  return codes;
}

/** Verify a login second factor: TOTP code, or a one-use recovery code. */
export async function verifySecondFactor(
  userId: string,
  code: string,
): Promise<boolean> {
  const db = requireDb();
  // The whole check runs in one transaction holding a row lock on
  // the account (penetration test 2026-12-03): the replay counter and
  // the single-use recovery codes were previously read, checked and
  // written in separate steps, so two simultaneous submissions of
  // the same code could both pass. Serialised per account, the
  // second one now always sees the first one's write.
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user?.totpEnabled || !user.totpSecret) return false;
    const secret = decryptSecret(user.totpSecret);
    if (!secret) return false;
    const matchedCounter = matchTotpCounter(secret, code);
    if (matchedCounter !== null) {
      // Replay guard (audit MIN-04): a counter at or below the last
      // accepted one has already been used, even inside its window.
      if (matchedCounter <= (user.totpLastCounter ?? -1)) return false;
      await tx.user.update({
        where: { id: userId },
        data: { totpLastCounter: matchedCounter },
      });
      return true;
    }
    const hashed = hashToken(normalizeRecoveryCode(code));
    if (user.totpRecoveryCodes.includes(hashed)) {
      await tx.user.update({
        where: { id: userId },
        data: {
          totpRecoveryCodes: user.totpRecoveryCodes.filter((c) => c !== hashed),
        },
      });
      await logAudit({
        actorId: userId,
        action: "auth.totp_recovery_used",
        entity: "user",
        entityId: userId,
      });
      return true;
    }
    return false;
  });
}

/** Turn two-factor off: current password + a valid second factor. */
export async function disableTotp(
  userId: string,
  password: string,
  code: string,
): Promise<void> {
  const db = requireDb();
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user?.passwordHash) {
    throw new AuthError("INVALID_CREDENTIALS", INVALID_CREDENTIALS);
  }
  const passwordOk = await verifyPassword(user.passwordHash, password);
  if (!passwordOk) {
    throw new AuthError("INVALID_CREDENTIALS", "Your password is incorrect.");
  }
  if (!(await verifySecondFactor(userId, code))) {
    throw new AuthError("VALIDATION", "That code did not match.");
  }
  await db.user.update({
    where: { id: userId },
    data: { totpSecret: null, totpEnabled: false, totpRecoveryCodes: [] },
  });
  await logAudit({
    actorId: userId,
    action: "auth.totp_disabled",
    entity: "user",
    entityId: userId,
  });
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
 * revokes every session and issues a fresh one (rotation).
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

  // Rotate the session on password change (audit MIN-09): every
  // existing session is revoked and a fresh token is issued, so a
  // token captured before the change dies with the old password.
  await revokeOtherSessions(user.id);
  await createSession(user.id);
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
 * Resend the email verification link (QA pass 2026-11-29). Silent
 * semantics like password reset: unknown emails, already verified
 * accounts and inactive accounts simply return, so the request can
 * never probe which addresses are registered. A fresh token replaces
 * the old one (see tokens.ts), and a mail failure is logged, not
 * thrown — the caller always shows the same "check your inbox".
 */
export async function resendVerification(email: string): Promise<void> {
  const db = getDb();
  if (!db) {
    return;
  }
  const user = await db.user.findUnique({
    where: { email: email.toLowerCase() },
  });
  if (!user || user.status !== "active" || user.emailVerifiedAt) {
    return;
  }
  const rawToken = await createAuthToken(user.id, "email_verify");
  try {
    await mailer.sendEmailVerification(user.email, rawToken);
  } catch (error) {
    console.error(
      `[auth] verification resend failed for ${user.email}:`,
      error instanceof Error ? error.message : error,
    );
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
  // The send is deferred until after the response (penetration test
  // 2026-12-03): awaiting the mail round trip only for accounts that
  // exist made the forgot-password response measurably slower for
  // registered emails — a timing channel that reveals exactly what
  // this flow is designed to hide. Outside a request context (tests,
  // scripts) `after` is unavailable, so fall back to sending inline.
  const send = async () => {
    try {
      await mailer.sendPasswordReset(user.email, rawToken);
    } catch {
      // Delivery failures stay invisible to the requester by design.
    }
  };
  try {
    after(send);
  } catch {
    await send();
  }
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
