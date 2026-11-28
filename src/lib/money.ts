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
