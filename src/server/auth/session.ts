import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import type { User } from "@prisma/client";
import { getDb } from "@/server/db";
import { SESSION_COOKIE_NAME } from "@/lib/session-cookie";
import { AuthError } from "./permissions";

/**
 * Database-backed sessions (M1, FR-AUTH-3).
 *
 * The client cookie carries a random 256-bit token; the database stores
 * only its SHA-256 hash, so a database leak does not leak usable
 * sessions. Sessions last 30 days. Validation runs on every request
 * (via `getCurrentUser`) and checks expiry AND the user's status, so
 * suspending or deactivating an account rejects its sessions on the
 * very next request (TRACK.md staff flow, step 5).
 */

export { SESSION_COOKIE_NAME };

/** 30 days, in seconds (cookie Max-Age) and milliseconds (expiry math). */
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const SESSION_DURATION_MS = SESSION_MAX_AGE_SECONDS * 1000;

/** Generate a new random session/auth token (base64url, 43 chars). Pure. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** SHA-256 hash of a token — the only form ever stored. Pure. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Expiry instant for a session created at `from`. Pure. */
export function sessionExpiresAt(from: Date = new Date()): Date {
  return new Date(from.getTime() + SESSION_DURATION_MS);
}

function sessionCookieOptions(expires: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires,
  };
}

/** Write the session cookie (Server Action / route handler context). */
export async function setSessionCookie(
  token: string,
  expiresAt: Date,
): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, token, sessionCookieOptions(expiresAt));
}

/** Remove the session cookie. */
export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, "", {
    ...sessionCookieOptions(new Date(0)),
    maxAge: 0,
  });
}

/** The raw session token from the current request's cookie, if any. */
export async function readSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE_NAME)?.value ?? null;
}

/**
 * Create a session for a user, store its hash, and set the cookie.
 * Returns the session expiry. Throws AuthError(UNAVAILABLE) without a
 * database — sign-in is impossible until one is connected.
 */
export async function createSession(userId: string): Promise<Date> {
  const db = getDb();
  if (!db) {
    throw new AuthError(
      "UNAVAILABLE",
      "Sign-in is unavailable until a database is connected.",
    );
  }
  const userAgent = (await headers()).get("user-agent");
  const token = generateToken();
  const expiresAt = sessionExpiresAt();
  await db.session.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt,
      userAgent,
    },
  });
  await setSessionCookie(token, expiresAt);
  return expiresAt;
}

export interface ValidatedSession {
  sessionId: string;
  user: User;
}

/**
 * Validate a raw session token against the database: the session must
 * exist, be unexpired, and belong to an `active` user. Expired sessions
 * are deleted on sight. Returns null for anything invalid — callers
 * treat null as "signed out". Returns null (never throws) without a
 * database or on any database error.
 */
export async function validateSessionToken(
  token: string,
): Promise<ValidatedSession | null> {
  const db = getDb();
  if (!db || !token) {
    return null;
  }
  try {
    const session = await db.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    if (!session) {
      return null;
    }
    if (session.expiresAt.getTime() <= Date.now()) {
      await db.session.delete({ where: { id: session.id } });
      return null;
    }
    if (session.user.status !== "active") {
      return null;
    }
    // Idle timeout for privileged roles (audit MIN-09): staff and
    // super admin sessions die after 24h without use; customer
    // sessions keep the plain 30-day absolute expiry. lastUsedAt is
    // touched at most every 15 minutes to bound the write rate.
    const now = Date.now();
    const isPrivileged =
      session.user.role === "staff" || session.user.role === "super_admin";
    if (isPrivileged && now - session.lastUsedAt.getTime() > 24 * 60 * 60 * 1000) {
      await db.session.delete({ where: { id: session.id } });
      return null;
    }
    if (now - session.lastUsedAt.getTime() > 15 * 60 * 1000) {
      await db.session
        .update({ where: { id: session.id }, data: { lastUsedAt: new Date(now) } })
        .catch(() => undefined);
    }
    return { sessionId: session.id, user: session.user };
  } catch {
    return null;
  }
}

/** The signed-in user for the current request, or null. */
export async function getCurrentUser(): Promise<User | null> {
  const token = await readSessionToken();
  if (!token) {
    return null;
  }
  const validated = await validateSessionToken(token);
  return validated?.user ?? null;
}

/** Like getCurrentUser, but throws AuthError(UNAUTHENTICATED). */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError("UNAUTHENTICATED", "You must be signed in.");
  }
  return user;
}

/** Revoke one session by its raw token (logout). No-op without a DB. */
export async function revokeSessionToken(token: string): Promise<void> {
  const db = getDb();
  if (!db || !token) {
    return;
  }
  try {
    await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  } catch {
    // Revocation is best-effort; the cookie is cleared regardless.
  }
}

/**
 * Revoke every session of a user except, optionally, one session id
 * (used by change-password: keep the current session, kill the rest).
 */
export async function revokeOtherSessions(
  userId: string,
  exceptSessionId?: string,
): Promise<void> {
  const db = getDb();
  if (!db) {
    return;
  }
  try {
    await db.session.deleteMany({
      where: {
        userId,
        ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
      },
    });
  } catch {
    // Best-effort, as above.
  }
}

/** The current request's validated session (id + user), or null. */
export async function getCurrentSession(): Promise<ValidatedSession | null> {
  const token = await readSessionToken();
  if (!token) {
    return null;
  }
  return validateSessionToken(token);
}
