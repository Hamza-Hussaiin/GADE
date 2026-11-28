import { describe, expect, it } from "vitest";
import { applyStockDelta, computeStock } from "@/server/services/inventory";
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
