import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * The pending two-factor challenge (FR-AUTH-9, final slice). After the
 * password step succeeds for a user with TOTP enabled, the browser
 * carries this short lived signed cookie to /login/verify; only a
 * valid TOTP or recovery code exchanges it for a real session.
 *
 * Value: `<userId>.<expiresMs>.<hmac>` where the HMAC is keyed by
 * SESSION_SECRET. Ten minute lifetime.
 */

export const TWO_FACTOR_COOKIE = "gade_2fa_pending";
const LIFETIME_MS = 10 * 60 * 1000;

/**
 * The challenge cookie is only as strong as its signing key (audit
 * CRIT-01): never fall back to an empty or short secret — fail loudly
 * instead of silently issuing forgeable cookies.
 */
function signingSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "SESSION_SECRET must be set to at least 32 characters to sign two-factor challenges.",
    );
  }
  return secret;
}

function sign(payload: string): string {
  return createHmac("sha256", signingSecret()).update(payload).digest("hex");
}

export async function setTwoFactorChallenge(userId: string): Promise<void> {
  const expiresMs = Date.now() + LIFETIME_MS;
  const payload = `${userId}.${expiresMs}`;
  const store = await cookies();
  store.set(TWO_FACTOR_COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(expiresMs),
  });
}

export async function readTwoFactorChallenge(): Promise<string | null> {
  const store = await cookies();
  const raw = store.get(TWO_FACTOR_COOKIE)?.value;
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 3) return null;
  const [userId, expiresText, signature] = parts;
  const expiresMs = Number(expiresText);
  if (!userId || !Number.isFinite(expiresMs) || expiresMs < Date.now()) {
    return null;
  }
  const expected = sign(`${userId}.${expiresText}`);
  if (
    expected.length !== signature.length ||
    !timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
  ) {
    return null;
  }
  return userId;
}

export async function clearTwoFactorChallenge(): Promise<void> {
  const store = await cookies();
  store.set(TWO_FACTOR_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
    maxAge: 0,
  });
}
