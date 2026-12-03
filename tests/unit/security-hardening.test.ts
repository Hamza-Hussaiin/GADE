import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  isEncryptedSecret,
} from "@/server/auth/secret-box";
import { generateRecoveryCode, normalizeRecoveryCode } from "@/server/auth/totp";
import { brandSettingsSchema } from "@/server/auth/validation";

/**
 * Penetration test 2026-12-03 — unit coverage for the hardening:
 * TOTP secrets encrypted at rest, longer recovery codes, and the
 * brand social URL scheme allow-list.
 */

const ORIGINAL_SECRET = process.env.SESSION_SECRET;

beforeEach(() => {
  process.env.SESSION_SECRET = "unit-test-session-secret-0123456789abcdef";
});
afterEach(() => {
  if (ORIGINAL_SECRET === undefined) {
    delete process.env.SESSION_SECRET;
  } else {
    process.env.SESSION_SECRET = ORIGINAL_SECRET;
  }
});

describe("secret-box (TOTP secrets at rest)", () => {
  it("round-trips a secret and never stores it in plaintext", () => {
    const stored = encryptSecret("JBSWY3DPEHPK3PXP");
    expect(stored).not.toContain("JBSWY3DPEHPK3PXP");
    expect(isEncryptedSecret(stored)).toBe(true);
    expect(decryptSecret(stored)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("produces a different ciphertext every time (random IV)", () => {
    expect(encryptSecret("JBSWY3DPEHPK3PXP")).not.toBe(
      encryptSecret("JBSWY3DPEHPK3PXP"),
    );
  });

  it("passes legacy plaintext secrets through unchanged", () => {
    expect(decryptSecret("JBSWY3DPEHPK3PXP")).toBe("JBSWY3DPEHPK3PXP");
    expect(isEncryptedSecret("JBSWY3DPEHPK3PXP")).toBe(false);
  });

  it("rejects a tampered ciphertext", () => {
    const stored = encryptSecret("JBSWY3DPEHPK3PXP");
    const tampered = stored.slice(0, -2) + (stored.endsWith("AA") ? "BB" : "AA");
    expect(decryptSecret(tampered)).toBeNull();
  });

  it("rejects ciphertext written under a different root secret", () => {
    const stored = encryptSecret("JBSWY3DPEHPK3PXP");
    process.env.SESSION_SECRET = "another-session-secret-0123456789abcdef00";
    expect(decryptSecret(stored)).toBeNull();
  });

  it("fails closed when the root secret is missing or short", () => {
    delete process.env.SESSION_SECRET;
    expect(() => encryptSecret("JBSWY3DPEHPK3PXP")).toThrow();
    process.env.SESSION_SECRET = "short";
    expect(() => encryptSecret("JBSWY3DPEHPK3PXP")).toThrow();
  });
});

describe("recovery codes", () => {
  it("are twelve characters in three groups (about 59 bits)", () => {
    const code = generateRecoveryCode();
    expect(code).toMatch(/^([A-Z2-9]{4}-){2}[A-Z2-9]{4}$/);
    expect(normalizeRecoveryCode(code)).toHaveLength(12);
  });

  it("do not repeat across a sample", () => {
    const codes = new Set(Array.from({ length: 50 }, () => generateRecoveryCode()));
    expect(codes.size).toBe(50);
  });
});

describe("brand social URL scheme allow-list", () => {
  const urlField = brandSettingsSchema.shape.instagramUrl;

  it("accepts https and http links and the empty value", () => {
    expect(urlField.safeParse("https://www.instagram.com/gade.pk").success).toBe(true);
    expect(urlField.safeParse("http://example.com/page").success).toBe(true);
    expect(urlField.safeParse("").success).toBe(true);
  });

  it("rejects script-bearing schemes", () => {
    expect(urlField.safeParse("javascript:alert(1)").success).toBe(false);
    expect(urlField.safeParse("data:text/html,<script>alert(1)</script>").success).toBe(false);
    expect(urlField.safeParse("vbscript:msgbox(1)").success).toBe(false);
    expect(urlField.safeParse("ftp://example.com/file").success).toBe(false);
    expect(urlField.safeParse("not a url").success).toBe(false);
  });
});
