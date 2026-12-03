import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

/**
 * Authenticated encryption for secrets that must be recoverable
 * (currently only TOTP seeds, which the verifier has to read back —
 * unlike passwords and tokens, they cannot be stored as hashes).
 *
 * Penetration test 2026-12-03: TOTP secrets were the one credential
 * class stored in plaintext, so a database leak would have handed
 * out live second factors, the Super Admin's included. Values are
 * now AES-256-GCM encrypted under a key derived from SESSION_SECRET
 * (the same root secret the 2FA challenge signer already fails
 * closed on). Stored shape: `v1:<iv>:<tag>:<ciphertext>`, each part
 * base64url.
 *
 * Backward compatibility: a stored value without the `v1:` prefix is
 * a legacy plaintext secret and is returned as-is, so accounts that
 * enrolled before encryption keep working; their stored value is
 * upgraded the next time they enrol.
 */

const PREFIX = "v1:";

function encryptionKey(): Buffer {
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.length < 32) {
    // Fail closed, exactly like the 2FA challenge signer: an absent
    // or weak root secret must never silently mean "no encryption".
    throw new Error(
      "SESSION_SECRET is missing or shorter than 32 characters; refusing to handle TOTP secrets.",
    );
  }
  return createHash("sha256").update(`gade:totp-secret:v1:${secret}`).digest();
}

/** Encrypt a plaintext secret for storage. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(plain, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return (
    PREFIX +
    [iv, tag, ciphertext].map((part) => part.toString("base64url")).join(":")
  );
}

/**
 * Recover the plaintext of a stored secret. Legacy plaintext values
 * pass through unchanged. Returns null when an encrypted value is
 * malformed or fails authentication (tampered, or the root secret
 * changed) — callers must treat null as "no usable secret".
 */
export function decryptSecret(stored: string): string | null {
  if (!stored.startsWith(PREFIX)) {
    return stored;
  }
  try {
    const [ivPart, tagPart, dataPart] = stored.slice(PREFIX.length).split(":");
    if (!ivPart || !tagPart || !dataPart) return null;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      encryptionKey(),
      Buffer.from(ivPart, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataPart, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

/** True when a stored secret is in the encrypted `v1:` format. */
export function isEncryptedSecret(stored: string): boolean {
  return stored.startsWith(PREFIX);
}
