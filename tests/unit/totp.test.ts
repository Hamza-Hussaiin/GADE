import { describe, expect, it } from "vitest";
import {
  base32Decode,
  base32Encode,
  generateRecoveryCode,
  hotp,
  normalizeRecoveryCode,
  totp,
  verifyTotp,
  matchTotpCounter,
} from "@/server/auth/totp";

// RFC 6238 Appendix B test secret: ASCII "12345678901234567890".
const RFC_SECRET_ASCII = Buffer.from("12345678901234567890", "ascii");
const RFC_SECRET_BASE32 = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("base32", () => {
  it("encodes the RFC secret", () => {
    expect(base32Encode(RFC_SECRET_ASCII)).toBe(RFC_SECRET_BASE32);
  });

  it("round trips", () => {
    expect(base32Decode(RFC_SECRET_BASE32).toString("ascii")).toBe(
      "12345678901234567890",
    );
  });
});

describe("hotp / totp (RFC 6238 vectors, 8 digit codes truncated to 6)", () => {
  it("matches the vector at T=59s (94287082)", () => {
    expect(hotp(RFC_SECRET_ASCII, 1)).toBe("287082");
  });

  it("matches the vector at T=1111111109s (07081804)", () => {
    expect(totp(RFC_SECRET_BASE32, 1111111109_000)).toBe("081804");
  });

  it("matches the vector at T=1234567890s (89005924)", () => {
    expect(totp(RFC_SECRET_BASE32, 1234567890_000)).toBe("005924");
  });
});

describe("verifyTotp", () => {
  const at = 1111111109_000;

  it("accepts the current code", () => {
    expect(verifyTotp(RFC_SECRET_BASE32, "081804", at)).toBe(true);
  });

  it("accepts a code from the neighbouring step (clock drift)", () => {
    const previous = totp(RFC_SECRET_BASE32, at - 30_000);
    expect(verifyTotp(RFC_SECRET_BASE32, previous, at)).toBe(true);
  });

  it("rejects a wrong or malformed code", () => {
    expect(verifyTotp(RFC_SECRET_BASE32, "999999", at)).toBe(false);
    expect(verifyTotp(RFC_SECRET_BASE32, "abcdef", at)).toBe(false);
    expect(verifyTotp(RFC_SECRET_BASE32, "12345", at)).toBe(false);
  });
});

describe("matchTotpCounter (audit MIN-04 replay guard)", () => {
  it("returns the matched counter so callers can reject replays", () => {
    const at = 59_000; // RFC vector time: counter 1, code 94287082 -> 287082
    expect(matchTotpCounter(RFC_SECRET_BASE32, "287082", at)).toBe(1);
    expect(matchTotpCounter(RFC_SECRET_BASE32, "999999", at)).toBeNull();
    expect(matchTotpCounter(RFC_SECRET_BASE32, "abcdef", at)).toBeNull();
  });
});

describe("recovery codes", () => {
  it("generates XXXX-XXXX-XXXX codes from the unambiguous alphabet", () => {
    for (let i = 0; i < 20; i += 1) {
      expect(generateRecoveryCode()).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    }
  });

  it("normalizes case and separators", () => {
    expect(normalizeRecoveryCode("k7qx-9m2p ")).toBe("K7QX9M2P");
  });
});
