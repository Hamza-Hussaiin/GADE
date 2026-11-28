import { hash, verify, type Algorithm } from "@node-rs/argon2";

// `Algorithm` is an ambient const enum in @node-rs/argon2, which
// `isolatedModules` forbids accessing at runtime; Argon2id is value 2.
const ARGON2ID = 2 as Algorithm;

/**
 * Password hashing (M1, FR-AUTH-2): argon2id only.
 *
 * Uses `@node-rs/argon2` (prebuilt binaries — the `argon2` package's
 * native node-gyp build is not available in every environment) with the
 * OWASP-recommended argon2id parameters: 19 MiB memory, 2 iterations,
 * parallelism 1. The encoded hash string carries its own parameters and
 * salt, so verification needs nothing else.
 *
 * This module imports nothing server-only, so `prisma/seed.ts` can use
 * the exact same hashing as the running app.
 */

const ARGON2ID_OPTIONS = {
  algorithm: ARGON2ID,
  memoryCost: 19456, // 19 MiB, in KiB
  timeCost: 2,
  parallelism: 1,
} as const;

/** Hash a plaintext password with argon2id. */
export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2ID_OPTIONS);
}

/**
 * Verify a plaintext password against a stored argon2id hash.
 * Returns false (never throws) for malformed or legacy hashes, so a bad
 * stored value behaves exactly like a wrong password.
 */
export async function verifyPassword(
  storedHash: string,
  password: string,
): Promise<boolean> {
  try {
    return await verify(storedHash, password);
  } catch {
    return false;
  }
}
