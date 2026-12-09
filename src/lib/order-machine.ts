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

/** Human-readable order number (FR-ORD-1): GADE-000123. */
export function formatOrderNumber(number: number): string {
  return `GADE-${String(number).padStart(6, "0")}`;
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
