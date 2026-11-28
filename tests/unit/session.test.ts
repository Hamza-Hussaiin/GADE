import { describe, expect, it } from "vitest";
import {
  SESSION_MAX_AGE_SECONDS,
  generateToken,
  hashToken,
  sessionExpiresAt,
} from "@/server/auth/session";
import { authTokenExpiresAt } from "@/server/auth/tokens";

describe("session tokens (FR-AUTH-3)", () => {
  it("generates unique, high-entropy tokens", () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
    // 32 random bytes, base64url-encoded.
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("stores only the SHA-256 hash — the hash is not the token", () => {
    const token = generateToken();
    const stored = hashToken(token);
    expect(stored).not.toBe(token);
    expect(stored).not.toContain(token);
    expect(stored).toMatch(/^[0-9a-f]{64}$/);
  });

  it("hashes deterministically, so a presented token validates against the stored hash", () => {
    const token = generateToken();
    // Round-trip: the same pure function used at creation and lookup.
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toBe(hashToken(generateToken()));
  });

  it("sets session expiry 30 days out", () => {
    const from = new Date("2026-11-28T00:00:00.000Z");
    const expires = sessionExpiresAt(from);
    expect(expires.getTime() - from.getTime()).toBe(
      SESSION_MAX_AGE_SECONDS * 1000,
    );
    expect(SESSION_MAX_AGE_SECONDS).toBe(30 * 24 * 60 * 60);
  });
});

describe("auth token expiry (email verify / password reset)", () => {
  const from = new Date("2026-11-28T00:00:00.000Z");

  it("gives email verification tokens 24 hours", () => {
    expect(
      authTokenExpiresAt("email_verify", from).getTime() - from.getTime(),
    ).toBe(24 * 60 * 60 * 1000);
  });

  it("gives password reset tokens 1 hour", () => {
    expect(
      authTokenExpiresAt("password_reset", from).getTime() - from.getTime(),
    ).toBe(60 * 60 * 1000);
  });
});
