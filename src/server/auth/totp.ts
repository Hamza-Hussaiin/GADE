import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * TOTP two-factor primitives (FR-AUTH-9, final slice). RFC 4226 HOTP +
 * RFC 6238 TOTP over HMAC-SHA1 with base32 secrets, the same scheme
 * every authenticator app (Google Authenticator, Authy, 1Password)
 * implements. No third-party dependency: the algorithm is small and
 * covered by the RFC test vectors in tests/unit/totp.test.ts.
 */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(text: string): Buffer {
  const clean = text.toUpperCase().replace(/[\s=]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) {
      throw new Error("Invalid base32 character.");
    }
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** A fresh 160-bit secret, base32 encoded for authenticator apps. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function hotp(secret: Buffer, counter: number): string {
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", secret).update(counterBuffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

export function totp(secretBase32: string, atMs: number = Date.now()): string {
  const counter = Math.floor(atMs / 1000 / 30);
  return hotp(base32Decode(secretBase32), counter);
}

/**
 * Verify a 6 digit code with a one step window either side (authenticator
 * clocks drift). Constant-time comparison per candidate.
 */
export function verifyTotp(
  secretBase32: string,
  code: string,
  atMs: number = Date.now(),
): boolean {
  return matchTotpCounter(secretBase32, code, atMs) !== null;
}

/**
 * The counter a code matches (±1 step window), or null. Login uses this
 * together with the user's stored last-accepted counter so a captured
 * code cannot be replayed inside its validity window (audit MIN-04).
 */
export function matchTotpCounter(
  secretBase32: string,
  code: string,
  atMs: number = Date.now(),
): number | null {
  const clean = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return null;
  const secret = base32Decode(secretBase32);
  const counter = Math.floor(atMs / 1000 / 30);
  for (const candidate of [counter - 1, counter, counter + 1]) {
    const expected = hotp(secret, candidate);
    if (
      expected.length === clean.length &&
      timingSafeEqual(Buffer.from(expected), Buffer.from(clean))
    ) {
      return candidate;
    }
  }
  return null;
}

/** otpauth:// URL for manual entry / QR encoding by the app. */
export function otpauthUrl(secretBase32: string, accountEmail: string): string {
  const label = encodeURIComponent(`GADE:${accountEmail}`);
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer: "GADE",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

const RECOVERY_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L

/**
 * One recovery code like "K7QX-9M2P-X4TD" (shown to the user once).
 * Twelve characters from the 31-character alphabet is about 59 bits
 * of entropy (penetration test 2026-12-03: the old eight characters
 * were only about 40 bits behind a fast SHA-256 hash, brute-forceable
 * offline against a leaked database). Codes issued earlier keep
 * working — verification hashes whatever the user types.
 */
export function generateRecoveryCode(): string {
  const bytes = randomBytes(12);
  const chars = Array.from(bytes, (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]);
  return `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8).join("")}`;
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[\s-]/g, "");
}
