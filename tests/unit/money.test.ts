import { describe, expect, it } from "vitest";
import { formatPKR, parseRupeesToPaisa } from "@/lib/money";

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
