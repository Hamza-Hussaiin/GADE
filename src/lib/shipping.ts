/**
 * Shipping + order totals (FR-CHK-4) — pure logic, integer paisa only.
 *
 * Zone matching: an active `city` zone whose value matches the order
 * city wins; otherwise an active `province` zone; otherwise the active
 * `all` fallback zone; otherwise 0 (no zone configured yet). Matching is
 * case-insensitive and trimmed. A free-delivery threshold (site setting,
 * paisa) zeroes the shipping fee when the subtotal reaches it. The COD
 * fee (site setting, paisa) applies only to COD orders.
 */

export interface ShippingZoneLike {
  matchType: string; // "city" | "province" | "all"
  matchValue: string | null;
  feePaisa: number;
  isActive: boolean;
}

function norm(value: string): string {
  return value.trim().toLowerCase();
}

export function matchZone(
  zones: readonly ShippingZoneLike[],
  city: string,
  province: string,
): ShippingZoneLike | null {
  const active = zones.filter((z) => z.isActive);
  const byCity = active.find(
    (z) => z.matchType === "city" && z.matchValue && norm(z.matchValue) === norm(city),
  );
  if (byCity) return byCity;
  const byProvince = active.find(
    (z) =>
      z.matchType === "province" &&
      z.matchValue &&
      norm(z.matchValue) === norm(province),
  );
  if (byProvince) return byProvince;
  return active.find((z) => z.matchType === "all") ?? null;
}

export interface OrderTotals {
  subtotalPaisa: number;
  shippingPaisa: number;
  codFeePaisa: number;
  totalPaisa: number;
}

export function computeTotals(input: {
  lines: ReadonlyArray<{ pricePaisa: number; qty: number }>;
  zones: readonly ShippingZoneLike[];
  city: string;
  province: string;
  paymentMethod: string;
  codFeePaisa: number;
  freeDeliveryThresholdPaisa: number | null;
}): OrderTotals {
  const subtotalPaisa = input.lines.reduce(
    (sum, line) => sum + line.pricePaisa * line.qty,
    0,
  );
  const zone = matchZone(input.zones, input.city, input.province);
  let shippingPaisa = zone ? zone.feePaisa : 0;
  if (
    input.freeDeliveryThresholdPaisa !== null &&
    input.freeDeliveryThresholdPaisa > 0 &&
    subtotalPaisa >= input.freeDeliveryThresholdPaisa
  ) {
    shippingPaisa = 0;
  }
  const codFeePaisa = input.paymentMethod === "cod" ? input.codFeePaisa : 0;
  return {
    subtotalPaisa,
    shippingPaisa,
    codFeePaisa,
    totalPaisa: subtotalPaisa + shippingPaisa + codFeePaisa,
  };
}
