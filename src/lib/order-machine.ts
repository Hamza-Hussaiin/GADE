/**
 * Order state machine (PRD section 6, FR-ORD-3) — pure logic.
 *
 * The ONLY legal status changes live here. `orders.transition()` in the
 * service layer enforces this table, checks the actor's permission for
 * staff moves, and writes an OrderEvent for every change (FR-ORD-12).
 * Illegal transitions throw in the service and are audit-logged.
 *
 * COD launch (owner decision 2026-11-29): orders start `pending` with
 * paymentStatus `unpaid`; staff confirmation happens by phone/WhatsApp
 * (FR-CHK-12). Marking a COD order delivered also collects the cash, so
 * the service flips paymentStatus to `cod_collected` on delivery.
 */

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "canceled",
  "return_requested",
  "refunded",
] as const;

export type OrderStatusValue = (typeof ORDER_STATUSES)[number];

export type TransitionActor = "customer" | "staff" | "system";

export interface TransitionRule {
  from: OrderStatusValue;
  to: OrderStatusValue;
  by: TransitionActor;
  /** Permission a staff actor needs; null for customer/system moves. */
  permission: string | null;
  /** Extra fields the transition requires (FR-ORD-5: ship needs both). */
  requires?: ReadonlyArray<"courier" | "tracking">;
}

export const TRANSITIONS: readonly TransitionRule[] = [
  { from: "pending", to: "confirmed", by: "staff", permission: "orders.process" },
  { from: "pending", to: "canceled", by: "customer", permission: null },
  { from: "confirmed", to: "canceled", by: "customer", permission: null },
  { from: "pending", to: "canceled", by: "staff", permission: "orders.cancel" },
  { from: "confirmed", to: "canceled", by: "staff", permission: "orders.cancel" },
  { from: "packed", to: "canceled", by: "staff", permission: "orders.cancel" },
  { from: "confirmed", to: "packed", by: "staff", permission: "orders.process" },
  {
    from: "packed",
    to: "shipped",
    by: "staff",
    permission: "orders.process",
    requires: ["courier", "tracking"],
  },
  { from: "shipped", to: "delivered", by: "staff", permission: "orders.process" },
  { from: "delivered", to: "return_requested", by: "customer", permission: null },
  { from: "return_requested", to: "refunded", by: "staff", permission: "orders.refund" },
  { from: "return_requested", to: "delivered", by: "staff", permission: "orders.refund" },
  { from: "canceled", to: "refunded", by: "staff", permission: "orders.refund" },
] as const;

export function findTransition(
  from: OrderStatusValue,
  to: OrderStatusValue,
  by: TransitionActor,
): TransitionRule | null {
  return (
    TRANSITIONS.find((t) => t.from === from && t.to === to && t.by === by) ??
    null
  );
}

/**
 * Step-back corrections (owner decision 2026-12-08, order status
 * safety slice). A staff member with orders.process may move an
 * order ONE step back along the forward chain when the status was
 * set by mistake. Corrections are internal only: no customer email
 * is sent, and the OrderEvent and audit entry are marked as a
 * correction. Final states (delivered, canceled, refunded) are
 * locked and can never be stepped back from, and a step back never
 * touches stock (only canceled releases stock, refunded restocks).
 */
export const STEP_BACK_TRANSITIONS: readonly TransitionRule[] = [
  { from: "confirmed", to: "pending", by: "staff", permission: "orders.process" },
  { from: "packed", to: "confirmed", by: "staff", permission: "orders.process" },
  { from: "shipped", to: "packed", by: "staff", permission: "orders.process" },
] as const;

export function findStepBackTransition(
  from: OrderStatusValue,
  to: OrderStatusValue,
): TransitionRule | null {
  return (
    STEP_BACK_TRANSITIONS.find((t) => t.from === from && t.to === to) ?? null
  );
}

/** Statuses an order may be stepped back to from `from`. */
export function stepBackStatuses(from: OrderStatusValue): OrderStatusValue[] {
  return STEP_BACK_TRANSITIONS.filter((t) => t.from === from).map((t) => t.to);
}

export function canTransition(
  from: OrderStatusValue,
  to: OrderStatusValue,
  by: TransitionActor,
): boolean {
  return findTransition(from, to, by) !== null;
}

/** Next statuses an actor may move an order to from `from`. */
export function nextStatuses(
  from: OrderStatusValue,
  by: TransitionActor,
): OrderStatusValue[] {
  return TRANSITIONS.filter((t) => t.from === from && t.by === by).map(
    (t) => t.to,
  );
}

/** FR-ORD-7: customers may cancel only before the order is Packed. */
export function customerCanCancel(status: OrderStatusValue): boolean {
  return status === "pending" || status === "confirmed";
}

export const PUBLIC_ORDER_ID_CHARSET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const PUBLIC_ORDER_ID_PATTERN = /^GADE-[A-HJ-KM-NP-Z2-9]{6}$/;

export interface OrderIdentifiers {
  internalNumber: number;
  publicId: string | null;
}

/**
 * Two order identifiers (FR-ORD-1, owner revision 2026-12-18):
 *
 * - Internal Order Number: the sequential order count, shown only
 *   in admin and labelled as internal.
 * - Public Order ID: GADE- plus six random characters for new
 *   orders, shown to the customer everywhere. The character set
 *   excludes 0, O, 1, I and L so it can be read aloud safely,
 * and at least three of its six characters are always letters.
 *
 * Orders placed before the change have no stored public ID. Their
 * public ID remains the GADE-000009 style number customers already
 * received, derived from the same internal sequence value.
 */
export function formatInternalOrderNumber(internalNumber: number): string {
  return String(internalNumber).padStart(6, "0");
}

export function formatPublicOrderId(order: OrderIdentifiers): string {
  return order.publicId ?? `GADE-${formatInternalOrderNumber(order.internalNumber)}`;
}

export type OrderNumberSearch =
  | { kind: "publicId"; publicId: string }
  | { kind: "internalNumber"; internalNumber: number };

/**
 * Parse an admin order search term. Accepts a full public ID
 * (GADE-7K4P9X), its six character suffix, an internal number
 * (000010 or 10), and the legacy format (GADE-000009). Returns null
 * for ordinary name and phone searches.
 */
export function parseOrderNumberSearch(term: string): OrderNumberSearch | null {
  const clean = term.trim().toUpperCase();
  if (PUBLIC_ORDER_ID_PATTERN.test(clean)) {
    return { kind: "publicId", publicId: clean };
  }
  if (
    /^[A-HJ-KM-NP-Z2-9]{6}$/.test(clean) &&
    /[A-Z]/.test(clean) &&
    /\d/.test(clean)
  ) {
    return { kind: "publicId", publicId: `GADE-${clean}` };
  }
  const legacy = /^GADE[-\s]?(\d+)$/.exec(clean);
  if (legacy) {
    return {
      kind: "internalNumber",
      internalNumber: Number.parseInt(legacy[1], 10),
    };
  }
  if (/^\d+$/.test(clean)) {
    return {
      kind: "internalNumber",
      internalNumber: Number.parseInt(clean, 10),
    };
  }
  return null;
}
export const ORDER_STATUS_LABELS: Record<OrderStatusValue, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  canceled: "Canceled",
  return_requested: "Return requested",
  refunded: "Refunded",
};

/** Readable payment wording for admin and account screens. */
export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cod: "Cash on Delivery",
  easypaisa: "Easypaisa",
  jazzcash: "JazzCash",
  card: "Card",
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  unpaid: "Unpaid",
  pending: "Payment pending",
  paid: "Paid",
  cod_collected: "Cash collected",
  failed: "Payment failed",
  partially_refunded: "Partly refunded",
  refunded: "Refunded",
};

export function paymentMethodLabel(method: string): string {
  return PAYMENT_METHOD_LABELS[method] ?? method;
}

export function paymentStatusLabel(status: string): string {
  return PAYMENT_STATUS_LABELS[status] ?? status;
}
