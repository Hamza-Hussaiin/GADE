import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/server/auth/password";

describe("password hashing (FR-AUTH-2, argon2id)", () => {
  it("produces an argon2id encoded hash", async () => {
    const stored = await hashPassword("a-strong-password");
    expect(stored.startsWith("$argon2id$")).toBe(true);
    expect(stored).not.toContain("a-strong-password");
  });

  it("verifies the correct password and rejects a wrong one", async () => {
    const stored = await hashPassword("correct horse battery");
    expect(await verifyPassword(stored, "correct horse battery")).toBe(true);
    expect(await verifyPassword(stored, "correct horse batter")).toBe(false);
    expect(await verifyPassword(stored, "")).toBe(false);
  });

  it("salts every hash — the same password hashes differently", async () => {
    const a = await hashPassword("same-password-123");
    const b = await hashPassword("same-password-123");
    expect(a).not.toBe(b);
    expect(await verifyPassword(a, "same-password-123")).toBe(true);
    expect(await verifyPassword(b, "same-password-123")).toBe(true);
  });

  it("treats malformed or legacy stored hashes as a wrong password", async () => {
    expect(await verifyPassword("not-a-hash", "whatever-123")).toBe(false);
    // The S0.3 seed placeholder format must never authenticate.
    expect(
      await verifyPassword("scrypt:deadbeef:cafebabe", "whatever-123"),
    ).toBe(false);
  });
});
