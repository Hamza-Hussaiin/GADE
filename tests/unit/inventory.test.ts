import { describe, expect, it } from "vitest";
import {
  applyStockDelta,
  computeStock,
  stockSetDelta,
} from "@/server/services/inventory";
import { stockSetSchema } from "@/server/catalog-schemas";
import { AuthError } from "@/server/auth/permissions";

/**
 * Inventory pure logic (M2): the movement ledger sums to the stock,
 * and a delta that would take stock below zero is rejected — the same
 * rule adjustStock enforces inside its transaction.
 */
describe("computeStock", () => {
  it("sums movement deltas", () => {
    expect(computeStock([])).toBe(0);
    expect(
      computeStock([{ delta: 10 }, { delta: -3 }, { delta: -2 }]),
    ).toBe(5);
    expect(computeStock([{ delta: 4 }, { delta: 6 }])).toBe(10);
  });
});

describe("applyStockDelta", () => {
  it("applies positive and negative deltas", () => {
    expect(applyStockDelta(10, 5)).toBe(15);
    expect(applyStockDelta(10, -4)).toBe(6);
    expect(applyStockDelta(3, -3)).toBe(0);
    expect(applyStockDelta(0, 7)).toBe(7);
  });

  it("rejects results below zero", () => {
    expect(() => applyStockDelta(2, -3)).toThrow(AuthError);
    expect(() => applyStockDelta(0, -1)).toThrow(/below zero/);
  });
});

describe("stockSetDelta (set stock to an exact level)", () => {
  it("computes the delta to reach the target from either direction", () => {
    expect(stockSetDelta(10, 40)).toBe(30);
    expect(stockSetDelta(40, 10)).toBe(-30);
    expect(stockSetDelta(0, 25)).toBe(25);
    expect(stockSetDelta(25, 0)).toBe(-25);
  });

  it("is zero when the level already matches (a no-op set)", () => {
    expect(stockSetDelta(12, 12)).toBe(0);
    expect(stockSetDelta(0, 0)).toBe(0);
  });

  it("rejects negative and non-integer targets", () => {
    expect(() => stockSetDelta(5, -1)).toThrow(AuthError);
    expect(() => stockSetDelta(5, 2.5)).toThrow(/whole number/);
  });
});

describe("stockSetSchema (set-stock form)", () => {
  it("accepts a whole target of zero or more, coercing form strings", () => {
    const parsed = stockSetSchema.safeParse({ variantId: "v1", target: "40", note: "" });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.target).toBe(40);
    expect(
      stockSetSchema.safeParse({ variantId: "v1", target: "0", note: "" }).success,
    ).toBe(true);
  });

  it("rejects negative, fractional and blank targets", () => {
    expect(
      stockSetSchema.safeParse({ variantId: "v1", target: "-3", note: "" }).success,
    ).toBe(false);
    expect(
      stockSetSchema.safeParse({ variantId: "v1", target: "2.5", note: "" }).success,
    ).toBe(false);
    expect(
      stockSetSchema.safeParse({ variantId: "v1", target: "", note: "" }).success,
    ).toBe(false);
    expect(stockSetSchema.safeParse({ variantId: "", target: "5", note: "" }).success).toBe(
      false,
    );
  });
});
