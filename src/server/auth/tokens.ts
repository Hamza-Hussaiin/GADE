import type { AuthTokenType } from "@prisma/client";
import { getDb } from "@/server/db";
import { generateToken, hashToken } from "./session";
import { AuthError } from "./permissions";

/**
 * Single-use auth tokens (M1, FR-AUTH-1/4): email verification and
 * password reset. The raw token is returned to the caller exactly once
 * (to be emailed); the database stores only its SHA-256 hash. Creating
 * a token invalidates every previous unused token of the same type for
 * that user, so only the latest email link works.
 */

const TOKEN_TTL_MS: Record<AuthTokenType, number> = {
  email_verify: 24 * 60 * 60 * 1000, // 24 hours
  password_reset: 60 * 60 * 1000, // 1 hour
};

/** Expiry instant for a token of `type` created at `from`. Pure. */
export function authTokenExpiresAt(
  type: AuthTokenType,
  from: Date = new Date(),
): Date {
  return new Date(from.getTime() + TOKEN_TTL_MS[type]);
}

/**
 * Create a token for a user. Returns the RAW token — hand it to the
 * mailer and never store or log it. Throws AuthError(UNAVAILABLE)
 * without a database.
 */
export async function createAuthToken(
  userId: string,
  type: AuthTokenType,
): Promise<string> {
  const db = getDb();
  if (!db) {
    throw new AuthError(
      "UNAVAILABLE",
      "This action is unavailable until a database is connected.",
    );
  }
  const rawToken = generateToken();
  await db.authToken.deleteMany({
    where: { userId, type, usedAt: null },
  });
  await db.authToken.create({
    data: {
      userId,
      type,
      tokenHash: hashToken(rawToken),
      expiresAt: authTokenExpiresAt(type),
    },
  });
  return rawToken;
}

/**
 * Consume a raw token: when it exists, matches `type`, is unused and is
 * unexpired, it is marked used and the owning user's id is returned.
 * Anything else returns null.
 */
export async function consumeAuthToken(
  rawToken: string,
  type: AuthTokenType,
): Promise<string | null> {
  const db = getDb();
  if (!db || !rawToken) {
    return null;
  }
  try {
    // Atomic claim (penetration test 2026-12-03): the previous
    // find-check-update sequence let two concurrent requests with
    // the same token both pass the unused check before either marked
    // it used. A single conditional update means exactly one caller
    // can ever claim a token.
    const claimed = await db.authToken.updateMany({
      where: {
        tokenHash: hashToken(rawToken),
        type,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) {
      return null;
    }
    const token = await db.authToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
    });
    return token?.userId ?? null;
  } catch {
    return null;
  }
}
