import {
  badgeMutedClass,
  badgeOutlineClass,
  badgeSolidClass,
} from "@/components/forms";
import {
  ORDER_STATUS_LABELS,
  type OrderStatusValue,
} from "@/lib/order-machine";

/**
 * One order status badge for every admin screen (2026-12-19).
 * Weight carries the meaning in monochrome: solid black for
 * delivered, outline for orders in motion, muted for canceled,
 * refunded and waiting states.
 */
export default function StatusBadge({ status }: { status: string }) {
  const label =
    ORDER_STATUS_LABELS[status as OrderStatusValue] ?? status;
  const className =
    status === "delivered"
      ? badgeSolidClass
      : status === "canceled" || status === "refunded"
        ? badgeMutedClass
        : badgeOutlineClass;
  return <span className={className}>{label}</span>;
}
