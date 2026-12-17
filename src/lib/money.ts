/**
 * Money helpers (M2). GADE money is ALWAYS integer paisa — never a
 * float, never rupees — everywhere in the database and in services
 * (TRACK.md visitor flow step 7). These two functions are the only
 * places that convert between paisa and display/input rupees. Pure.
 */

const rupeeGrouping = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});
const paisaGrouping = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Format integer paisa for display: whole rupees render without
 * decimals ("PKR 1,250"), otherwise two decimals ("PKR 1,250.50").
 */
export function formatPKR(paisa: number): string {
  const value = Math.trunc(paisa);
  const sign = value < 0 ? "-" : "";
  const absolute = Math.abs(value);
  if (absolute % 100 === 0) {
    return `${sign}PKR ${rupeeGrouping.format(absolute / 100)}`;
  }
  return `${sign}PKR ${paisaGrouping.format(absolute / 100)}`;
}

/**
 * Parse a rupee amount typed into an admin form ("2499", "2,499",
 * "2499.50", optionally prefixed with "PKR") into integer paisa.
 * Returns null for anything that is not a clean, non-negative amount
 * with at most two decimal places.
 */
export function parseRupeesToPaisa(input: string): number | null {
  const cleaned = input.trim().replace(/^PKR\s*/i, "").replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const [rupeesPart, paisaPart = ""] = cleaned.split(".");
  const rupees = Number(rupeesPart);
  const paisa = Number(paisaPart.padEnd(2, "0"));
  const total = rupees * 100 + paisa;
  return Number.isSafeInteger(total) ? total : null;
}

/** Highest product discount the owner can set (percent). */
export const MAX_DISCOUNT_PERCENT = 90;

/**
 * The price a customer actually pays for a variant (owner request,
 * 2026-12-18): the variant price reduced by the product's discount
 * percentage, rounded to the nearest whole rupee so displayed and
 * charged prices stay clean. This is the ONE place discount maths
 * lives; every display, cart, checkout and order path reads the
 * effective price from here (directly or via VariantDetail), so the
 * amount shown is always the amount charged. A 0 percent discount
 * returns the price untouched, odd paisa included. The result is
 * never zero or negative and never above the original price, even
 * at the 90 percent cap on a very cheap variant. Pure.
 */
export function effectivePricePaisa(
  pricePaisa: number,
  discountPercent: number,
): number {
  const price = Math.trunc(pricePaisa);
  const percent = Math.min(
    MAX_DISCOUNT_PERCENT,
    Math.max(0, Math.trunc(discountPercent)),
  );
  if (percent === 0 || price <= 0) {
    return price;
  }
  const reduced = (price * (100 - percent)) / 100;
  const roundedToRupee = Math.round(reduced / 100) * 100;
  return Math.min(price, Math.max(100, roundedToRupee));
}
