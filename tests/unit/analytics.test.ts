import { describe, expect, it } from "vitest";
import {
  computeAnalytics,
  ordersToCsv,
  pktDayStartMs,
  pktMonthStartMs,
  pktWeekStartMs,
  type AnalyticsOrder,
} from "@/server/services/analytics";

// Fixed "now": Wednesday 2026-12-02 15:00 PKT = 10:00 UTC.
const NOW = new Date("2026-12-02T10:00:00.000Z");
const DAY = 86_400_000;

function order(
  partial: Partial<AnalyticsOrder> & { daysAgo?: number },
): AnalyticsOrder {
  const { daysAgo = 0, ...rest } = partial;
  return {
    internalNumber: 1,
    publicId: null,
    status: "delivered",
    paymentStatus: "cod_collected",
    totalPaisa: 100_000,
    createdAt: new Date(NOW.getTime() - daysAgo * DAY),
    items: [{ productName: "Essential Crew Neck Tee", qty: 1, pricePaisa: 100_000 }],
    ...rest,
  };
}

describe("PKT period helpers", () => {
  it("day start is PKT midnight (19:00 UTC the day before)", () => {
    expect(new Date(pktDayStartMs(NOW)).toISOString()).toBe(
      "2026-12-01T19:00:00.000Z",
    );
  });

  it("week starts on Monday (2026-11-30 PKT)", () => {
    expect(new Date(pktWeekStartMs(NOW)).toISOString()).toBe(
      "2026-11-29T19:00:00.000Z",
    );
  });

  it("month starts on the 1st PKT", () => {
    expect(new Date(pktMonthStartMs(NOW)).toISOString()).toBe(
      "2026-11-30T19:00:00.000Z",
    );
  });
});

describe("computeAnalytics (PRD section 7)", () => {
  const range = { fromMs: NOW.getTime() - 7 * DAY, toMs: NOW.getTime() };

  it("counts all statuses but excludes canceled from revenue", () => {
    const result = computeAnalytics(
      [
        order({ status: "delivered" }),
        order({ status: "canceled", paymentStatus: "unpaid" }),
        order({ status: "pending", paymentStatus: "unpaid" }),
      ],
      range,
      NOW,
    );
    expect(result.totalOrders).toBe(3);
    expect(result.salesRevenuePaisa).toBe(200_000);
    expect(result.deliveredRevenuePaisa).toBe(100_000);
    expect(result.averageOrderValuePaisa).toBe(100_000);
  });

  it("subtracts refunds from sales revenue", () => {
    const result = computeAnalytics(
      [
        order({ status: "delivered" }),
        order({ status: "refunded", paymentStatus: "refunded" }),
      ],
      range,
      NOW,
    );
    expect(result.salesRevenuePaisa).toBe(100_000);
  });

  it("ignores orders outside the range", () => {
    const result = computeAnalytics([order({ daysAgo: 40 })], range, NOW);
    expect(result.totalOrders).toBe(0);
    expect(result.salesRevenuePaisa).toBe(0);
  });

  it("ranks top products by units and revenue", () => {
    const result = computeAnalytics(
      [
        order({
          items: [
            { productName: "Tee", qty: 3, pricePaisa: 10_000 },
            { productName: "Tote", qty: 1, pricePaisa: 90_000 },
          ],
        }),
      ],
      range,
      NOW,
    );
    expect(result.topByUnits[0]).toMatchObject({ name: "Tee", units: 3 });
    expect(result.topByRevenue[0]).toMatchObject({
      name: "Tote",
      revenuePaisa: 90_000,
    });
  });

  it("compares week to date against the same span last week", () => {
    const result = computeAnalytics(
      [
        order({ daysAgo: 1 }), // this week (Mon Nov 30 onwards PKT)
        order({ daysAgo: 8 }), // same span last week
      ],
      range,
      NOW,
    );
    expect(result.weekGrowth.currentPaisa).toBe(100_000);
    expect(result.weekGrowth.previousPaisa).toBe(100_000);
    expect(result.weekGrowth.percent).toBe(0);
  });
});

describe("ordersToCsv (audit MAJ-08)", () => {
  const base = {
    internalNumber: 7,
    publicId: null as string | null,
    createdAt: new Date("2026-11-29T10:00:00.000Z"),
    city: "Lahore",
    status: "pending",
    paymentStatus: "unpaid",
    paymentMethod: "cod",
    totalPaisa: 10000,
  };

  it("neutralises spreadsheet formula injection in customer fields", () => {
    const csv = ordersToCsv([
      { ...base, customerName: "=HYPERLINK(\"https://evil.example\",\"x\")" },
      { ...base, internalNumber: 8, customerName: "+2+2" },
    ]);
    const rows = csv.split("\n");
    expect(rows[1]).toContain("'=HYPERLINK");
    expect(rows[2]).toContain("'+2+2");
    // No data field may begin a cell with a formula trigger.
    for (const row of rows.slice(1)) {
      for (const cell of row.split(",")) {
        expect(cell.startsWith("=")).toBe(false);
      }
    }
  });

  it("exports public IDs with labelled internal numbers", () => {
    const csv = ordersToCsv([
      { ...base, internalNumber: 9, customerName: "Legacy Customer" },
      {
        ...base,
        internalNumber: 10,
        publicId: "GADE-7K4P9X",
        customerName: "New Customer",
      },
    ]);
    const rows = csv.split("\n");
    expect(rows[0]).toContain("Order,Internal order,");
    expect(rows[1]?.startsWith("GADE-000009,000009,")).toBe(true);
    expect(rows[2]?.startsWith("GADE-7K4P9X,000010,")).toBe(true);
  });

  it("quotes the date column so its comma cannot shift the columns", () => {
    const csv = ordersToCsv([{ ...base, customerName: "Ayesha" }]);
    const row = csv.split("\n")[1];
    expect(row).toContain('"');
    expect(row.endsWith("100.00")).toBe(true);
    expect(row.split('",').length).toBeGreaterThan(1);
  });
});
