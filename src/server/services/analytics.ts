import { getDb } from "@/server/db";
import { formatInternalOrderNumber, formatPublicOrderId } from "@/lib/order-machine";

/**
 * Super Admin analytics (FR-ADM-4, FR-ADM-5, PRD section 7). All
 * periods are Asia/Karachi (fixed UTC+5, no daylight saving). The
 * metric maths is a pure function over plain order rows so it is
 * unit tested without a database; getAnalytics only fetches rows.
 *
 * Definitions (PRD section 7, shown beside every figure in the UI):
 * - Total Orders: orders placed in the period, all statuses.
 * - Total Sales Revenue: sum of order totals for orders not
 *   Canceled, minus refunds (fully refunded orders subtract their
 *   full total; partial refunds are noted on the order).
 * - Delivered Revenue: sum of order totals for Delivered orders.
 * - Average Order Value: Total Sales Revenue / non-canceled orders.
 * - Growth: week to date (from Monday) and month to date, each
 *   versus the same span of the previous week / month.
 * - Top Products: units and revenue from non-canceled orders.
 */

export const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;

export interface AnalyticsOrderItem {
  productName: string;
  qty: number;
  pricePaisa: number;
}

export interface AnalyticsOrder {
  internalNumber: number;
  publicId: string | null;
  status: string;
  paymentStatus: string;
  totalPaisa: number;
  createdAt: Date;
  items: AnalyticsOrderItem[];
}

export type AnalyticsRangeKey = "7d" | "30d" | "month";

export const ANALYTICS_RANGES: Array<{ key: AnalyticsRangeKey; label: string }> = [
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "month", label: "This month" },
];

/** UTC instant of the PKT midnight that starts the day containing `at`. */
export function pktDayStartMs(at: Date): number {
  const pkt = new Date(at.getTime() + PKT_OFFSET_MS);
  return (
    Date.UTC(pkt.getUTCFullYear(), pkt.getUTCMonth(), pkt.getUTCDate()) -
    PKT_OFFSET_MS
  );
}

/** UTC instant of PKT midnight on the Monday of the week containing `at`. */
export function pktWeekStartMs(at: Date): number {
  const dayStart = pktDayStartMs(at);
  const pkt = new Date(dayStart + PKT_OFFSET_MS);
  const dayOfWeek = pkt.getUTCDay(); // 0 Sunday .. 6 Saturday, in PKT
  const sinceMonday = (dayOfWeek + 6) % 7;
  return dayStart - sinceMonday * 86_400_000;
}

/** UTC instant of PKT midnight on the 1st of the month containing `at`. */
export function pktMonthStartMs(at: Date): number {
  const pkt = new Date(at.getTime() + PKT_OFFSET_MS);
  return Date.UTC(pkt.getUTCFullYear(), pkt.getUTCMonth(), 1) - PKT_OFFSET_MS;
}

export function rangeBoundsMs(
  key: AnalyticsRangeKey,
  now: Date,
): { fromMs: number; toMs: number } {
  const toMs = now.getTime();
  if (key === "7d") return { fromMs: pktDayStartMs(now) - 6 * 86_400_000, toMs };
  if (key === "30d") return { fromMs: pktDayStartMs(now) - 29 * 86_400_000, toMs };
  return { fromMs: pktMonthStartMs(now), toMs };
}

function salesRevenue(orders: AnalyticsOrder[]): number {
  let total = 0;
  for (const order of orders) {
    if (order.status === "canceled") continue;
    total += order.totalPaisa;
    if (order.status === "refunded" || order.paymentStatus === "refunded") {
      total -= order.totalPaisa;
    }
  }
  return total;
}

function inSpan(order: AnalyticsOrder, fromMs: number, toMs: number): boolean {
  const at = order.createdAt.getTime();
  return at >= fromMs && at <= toMs;
}

export interface GrowthFigure {
  currentPaisa: number;
  previousPaisa: number;
  /** Percent change, or null when the previous span had no revenue. */
  percent: number | null;
}

function growth(
  orders: AnalyticsOrder[],
  currentFromMs: number,
  spanMs: number,
  nowMs: number,
): GrowthFigure {
  const current = salesRevenue(
    orders.filter((order) => inSpan(order, currentFromMs, nowMs)),
  );
  const previous = salesRevenue(
    orders.filter((order) =>
      inSpan(order, currentFromMs - spanMs, nowMs - spanMs),
    ),
  );
  return {
    currentPaisa: current,
    previousPaisa: previous,
    percent:
      previous > 0 ? ((current - previous) / previous) * 100 : null,
  };
}

export interface TopProduct {
  name: string;
  units: number;
  revenuePaisa: number;
}

export interface AnalyticsResult {
  totalOrders: number;
  statusBreakdown: Array<{ status: string; count: number }>;
  salesRevenuePaisa: number;
  deliveredRevenuePaisa: number;
  averageOrderValuePaisa: number;
  topByUnits: TopProduct[];
  topByRevenue: TopProduct[];
  weekGrowth: GrowthFigure;
  monthGrowth: GrowthFigure;
}

export function computeAnalytics(
  orders: AnalyticsOrder[],
  range: { fromMs: number; toMs: number },
  now: Date,
): AnalyticsResult {
  const inRange = orders.filter((order) => inSpan(order, range.fromMs, range.toMs));

  const breakdown = new Map<string, number>();
  for (const order of inRange) {
    breakdown.set(order.status, (breakdown.get(order.status) ?? 0) + 1);
  }

  const revenue = salesRevenue(inRange);
  const nonCanceled = inRange.filter((order) => order.status !== "canceled");
  const deliveredRevenue = inRange
    .filter((order) => order.status === "delivered")
    .reduce((sum, order) => sum + order.totalPaisa, 0);

  const products = new Map<string, TopProduct>();
  for (const order of nonCanceled) {
    for (const item of order.items) {
      const entry =
        products.get(item.productName) ??
        { name: item.productName, units: 0, revenuePaisa: 0 };
      entry.units += item.qty;
      entry.revenuePaisa += item.pricePaisa * item.qty;
      products.set(item.productName, entry);
    }
  }
  const all = [...products.values()];

  const nowMs = now.getTime();
  const weekFrom = pktWeekStartMs(now);
  const monthFrom = pktMonthStartMs(now);
  const previousMonthFrom = (() => {
    const pkt = new Date(monthFrom + PKT_OFFSET_MS);
    return Date.UTC(pkt.getUTCFullYear(), pkt.getUTCMonth() - 1, 1) - PKT_OFFSET_MS;
  })();

  return {
    totalOrders: inRange.length,
    statusBreakdown: [...breakdown.entries()].map(([status, count]) => ({
      status,
      count,
    })),
    salesRevenuePaisa: revenue,
    deliveredRevenuePaisa: deliveredRevenue,
    averageOrderValuePaisa:
      nonCanceled.length > 0 ? Math.round(revenue / nonCanceled.length) : 0,
    topByUnits: [...all].sort((a, b) => b.units - a.units).slice(0, 5),
    topByRevenue: [...all].sort((a, b) => b.revenuePaisa - a.revenuePaisa).slice(0, 5),
    weekGrowth: growth(orders, weekFrom, 7 * 86_400_000, nowMs),
    monthGrowth: growth(orders, monthFrom, monthFrom - previousMonthFrom, nowMs),
  };
}

/** Fetch the rows for a range (plus the growth comparison spans). */
export async function getAnalytics(
  key: AnalyticsRangeKey,
  now: Date = new Date(),
): Promise<AnalyticsResult | null> {
  const db = getDb();
  if (!db) return null;
  const range = rangeBoundsMs(key, now);
  const monthFrom = pktMonthStartMs(now);
  const pkt = new Date(monthFrom + PKT_OFFSET_MS);
  const previousMonthFrom =
    Date.UTC(pkt.getUTCFullYear(), pkt.getUTCMonth() - 1, 1) - PKT_OFFSET_MS;
  const fetchFromMs = Math.min(
    range.fromMs,
    pktWeekStartMs(now) - 7 * 86_400_000,
    previousMonthFrom,
  );
  const rows = await db.order.findMany({
    where: { createdAt: { gte: new Date(fetchFromMs) } },
    include: { items: true },
    orderBy: { createdAt: "asc" },
  });
  return computeAnalytics(
    rows.map((row) => ({
      internalNumber: row.internalNumber,
      publicId: row.publicId,
      status: row.status,
      paymentStatus: row.paymentStatus,
      totalPaisa: row.totalPaisa,
      createdAt: row.createdAt,
      items: row.items.map((item) => ({
        productName: item.productName,
        qty: item.qty,
        pricePaisa: item.pricePaisa,
      })),
    })),
    range,
    now,
  );
}

/** Orders in a range for the CSV export (FR-ADM-5). */
export async function getOrdersForExport(
  key: AnalyticsRangeKey,
  now: Date = new Date(),
) {
  const db = getDb();
  if (!db) return [];
  const range = rangeBoundsMs(key, now);
  return db.order.findMany({
    where: {
      createdAt: { gte: new Date(range.fromMs), lte: new Date(range.toMs) },
    },
    orderBy: { createdAt: "asc" },
  });
}

export function ordersToCsv(
  orders: Array<{
    internalNumber: number;
    publicId: string | null;
    createdAt: Date;
    customerName: string;
    city: string;
    status: string;
    paymentStatus: string;
    paymentMethod: string;
    totalPaisa: number;
  }>,
): string {
  const escape = (value: string) => {
    // Spreadsheet formula injection (audit MAJ-08): a field a customer
    // controls (name, city) must never reach Excel/Sheets starting with
    // a formula trigger character.
    const guarded = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[",\n]/.test(guarded)
      ? `"${guarded.replace(/"/g, '""')}"`
      : guarded;
  };
  const header =
    "Order,Internal order,Date (Asia/Karachi),Customer,City,Status,Payment status,Method,Total (PKR)";
  const lines = orders.map((order) =>
    [
      formatPublicOrderId(order),
      formatInternalOrderNumber(order.internalNumber),
      escape(order.createdAt.toLocaleString("en-PK", { timeZone: "Asia/Karachi" })),
      escape(order.customerName),
      escape(order.city),
      order.status,
      order.paymentStatus,
      order.paymentMethod,
      (order.totalPaisa / 100).toFixed(2),
    ].join(","),
  );
  return [header, ...lines].join("\n");
}
