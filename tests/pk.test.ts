import { describe, expect, it } from "vitest";
import { isValidPkMobile, normalizePkMobile, toWaMe } from "@/lib/pk";

describe("Pakistani mobile validation (FR-CHK-3)", () => {
  it("accepts local and international forms", () => {
    expect(normalizePkMobile("0300 1896186")).toBe("03001896186");
    expect(normalizePkMobile("0300-1896186")).toBe("03001896186");
    expect(normalizePkMobile("+92 300 1896186")).toBe("03001896186");
    expect(normalizePkMobile("923001896186")).toBe("03001896186");
  });

  it("rejects junk", () => {
    expect(isValidPkMobile("12345")).toBe(false);
    expect(isValidPkMobile("04001896186")).toBe(false);
    expect(isValidPkMobile("0300189618")).toBe(false);
    expect(isValidPkMobile("")).toBe(false);
  });

  it("converts to wa.me form", () => {
    expect(toWaMe("03001896186")).toBe("923001896186");
  });
});
