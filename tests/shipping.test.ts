import { describe, expect, it } from "vitest";
import { computeTotals, matchZone, type ShippingZoneLike } from "@/lib/shipping";

const zones: ShippingZoneLike[] = [
  { matchType: "all", matchValue: null, feePaisa: 25000, isActive: true },
  { matchType: "province", matchValue: "Sindh", feePaisa: 20000, isActive: true },
  { matchType: "city", matchValue: "Karachi", feePaisa: 15000, isActive: true },
  { matchType: "city", matchValue: "Lahore", feePaisa: 1000, isActive: false },
];

describe("shipping zones (FR-CHK-4)", () => {
  it("city beats province beats fallback, case-insensitively", () => {
    expect(matchZone(zones, "karachi", "Sindh")?.feePaisa).toBe(15000);
    expect(matchZone(zones, "Hyderabad", "sindh")?.feePaisa).toBe(20000);
    expect(matchZone(zones, "Multan", "Punjab")?.feePaisa).toBe(25000);
  });

  it("ignores inactive zones", () => {
    expect(matchZone(zones, "Lahore", "Punjab")?.feePaisa).toBe(25000);
  });

  it("computes totals in paisa with a COD fee only for COD", () => {
    const lines = [{ pricePaisa: 249900, qty: 2 }];
    const cod = computeTotals({
      lines, zones, city: "Multan", province: "Punjab",
      paymentMethod: "cod", codFeePaisa: 10000, freeDeliveryThresholdPaisa: null,
    });
    expect(cod).toEqual({ subtotalPaisa: 499800, shippingPaisa: 25000, codFeePaisa: 10000, totalPaisa: 534800 });
    const online = computeTotals({
      lines, zones, city: "Multan", province: "Punjab",
      paymentMethod: "card", codFeePaisa: 10000, freeDeliveryThresholdPaisa: null,
    });
    expect(online.codFeePaisa).toBe(0);
  });

  it("free-delivery threshold zeroes shipping at or above it", () => {
    const totals = computeTotals({
      lines: [{ pricePaisa: 500000, qty: 1 }], zones, city: "Multan", province: "Punjab",
      paymentMethod: "cod", codFeePaisa: 0, freeDeliveryThresholdPaisa: 500000,
    });
    expect(totals.shippingPaisa).toBe(0);
  });
});
