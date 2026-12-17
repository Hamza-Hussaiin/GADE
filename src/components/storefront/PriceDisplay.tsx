import { effectivePricePaisa, formatPKR } from "@/lib/money";

/**
 * Price display with the product discount (owner request,
 * 2026-12-18, from his reference picture): the sale price prominent
 * in black, the original price struck through in medium grey, and
 * the percentage off beside it. Black and grey only, per the locked
 * monochrome theme. With no discount this renders the plain price
 * exactly as before. The sale amount comes from the same
 * effectivePricePaisa helper the cart and checkout charge from, so
 * what is shown is what is paid.
 */
export default function PriceDisplay({
  originalPaisa,
  discountPercent,
  qty = 1,
  size = "sm",
}: {
  /** Variant price before any discount, integer paisa. */
  originalPaisa: number;
  /** Product discount percentage, 0 to 90. */
  discountPercent: number;
  /** Line quantity for cart and checkout totals. */
  qty?: number;
  size?: "sm" | "lg";
}) {
  const salePaisa = effectivePricePaisa(originalPaisa, discountPercent);
  if (discountPercent <= 0 || salePaisa >= originalPaisa) {
    return <>{formatPKR(originalPaisa * qty)}</>;
  }
  const saleClass =
    size === "lg"
      ? "text-xl font-semibold text-black"
      : "font-semibold text-black";
  const originalClass =
    size === "lg" ? "text-base text-medium-grey line-through" : "text-medium-grey line-through";
  const chipClass =
    size === "lg"
      ? "bg-light-grey px-2 py-0.5 text-xs font-semibold text-black"
      : "bg-light-grey px-1.5 py-0.5 text-[11px] font-semibold text-black";
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className="sr-only">
        {formatPKR(salePaisa * qty)}, was {formatPKR(originalPaisa * qty)},{" "}
        {discountPercent} percent off
      </span>
      <span aria-hidden="true" className={saleClass}>
        {formatPKR(salePaisa * qty)}
      </span>
      <span aria-hidden="true" className={originalClass}>
        {formatPKR(originalPaisa * qty)}
      </span>
      <span aria-hidden="true" className={chipClass}>
        -{discountPercent}%
      </span>
    </span>
  );
}
