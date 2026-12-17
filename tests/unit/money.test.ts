import { describe, expect, it } from "vitest";
import {
  effectivePricePaisa,
  formatPKR,
  parseRupeesToPaisa,
} from "@/lib/money";

/**
 * Money (M2): integer paisa everywhere; formatPKR renders whole rupees
 * without decimals and fractions with two; the parser accepts the
 * shapes an admin types into a rupees field and rejects the rest.
 */
describe("formatPKR", () => {
  it("formats whole rupees without decimals, with grouping", () => {
    expect(formatPKR(125000)).toBe("PKR 1,250");
    expect(formatPKR(249900)).toBe("PKR 2,499");
    expect(formatPKR(0)).toBe("PKR 0");
    expect(formatPKR(100000000)).toBe("PKR 1,000,000");
  });

  it("formats fractional amounts with two decimals", () => {
    expect(formatPKR(125050)).toBe("PKR 1,250.50");
    expect(formatPKR(99)).toBe("PKR 0.99");
    expect(formatPKR(5)).toBe("PKR 0.05");
  });

  it("handles negative amounts", () => {
    expect(formatPKR(-50000)).toBe("-PKR 500");
  });
});

describe("parseRupeesToPaisa", () => {
  it("parses plain, grouped and decimal rupees", () => {
    expect(parseRupeesToPaisa("2499")).toBe(249900);
    expect(parseRupeesToPaisa("2,499")).toBe(249900);
    expect(parseRupeesToPaisa("2499.50")).toBe(249950);
    expect(parseRupeesToPaisa("2499.5")).toBe(249950);
    expect(parseRupeesToPaisa("0.99")).toBe(99);
    expect(parseRupeesToPaisa("PKR 1,250")).toBe(125000);
    expect(parseRupeesToPaisa("  300  ")).toBe(30000);
  });

  it("rejects invalid input", () => {
    expect(parseRupeesToPaisa("")).toBeNull();
    expect(parseRupeesToPaisa("abc")).toBeNull();
    expect(parseRupeesToPaisa("-100")).toBeNull();
    expect(parseRupeesToPaisa("10.999")).toBeNull();
    expect(parseRupeesToPaisa("1.2.3")).toBeNull();
  });

  it("round-trips through formatPKR", () => {
    expect(formatPKR(parseRupeesToPaisa("2,499") ?? -1)).toBe("PKR 2,499");
    expect(formatPKR(parseRupeesToPaisa("1250.50") ?? -1)).toBe("PKR 1,250.50");
  });
});

describe("effectivePricePaisa (product discounts, 2026-12-18)", () => {
  it("returns the price untouched at 0 percent, odd paisa included", () => {
    expect(effectivePricePaisa(122900, 0)).toBe(122900);
    expect(effectivePricePaisa(122950, 0)).toBe(122950);
    expect(effectivePricePaisa(99, 0)).toBe(99);
  });

  it("reduces by the percentage and rounds to the nearest rupee", () => {
    // The owner's reference picture: Rs.1,229 at 7 percent off.
    expect(effectivePricePaisa(122900, 7)).toBe(114300);
    expect(effectivePricePaisa(220000, 10)).toBe(198000);
    expect(effectivePricePaisa(249900, 25)).toBe(187400);
    // Odd paisa prices round to a clean whole rupee.
    expect(effectivePricePaisa(122950, 7)).toBe(114300);
    expect(effectivePricePaisa(99999, 33)).toBe(67000);
    // Exactly half a rupee rounds up.
    expect(effectivePricePaisa(100050, 10)).toBe(90000);
    expect(effectivePricePaisa(100150, 10)).toBe(90100);
  });

  it("never reaches zero or negative at the 90 percent cap", () => {
    expect(effectivePricePaisa(220000, 90)).toBe(22000);
    expect(effectivePricePaisa(1000, 90)).toBe(100);
    expect(effectivePricePaisa(150, 90)).toBe(100);
    expect(effectivePricePaisa(50, 90)).toBe(50);
    expect(effectivePricePaisa(100, 90)).toBe(100);
  });

  it("clamps out of range percentages instead of trusting them", () => {
    expect(effectivePricePaisa(100000, 100)).toBe(10000);
    expect(effectivePricePaisa(100000, -5)).toBe(100000);
  });
});
