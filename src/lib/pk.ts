/**
 * Pakistani mobile validation (FR-CHK-3) — pure.
 *
 * Accepts local (03XX-XXXXXXX, spaces/dashes tolerated) and
 * international (+92 / 92) forms; normalises everything to the local
 * 11-digit `03XXXXXXXXX` form stored on addresses and orders.
 */
export function normalizePkMobile(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "").replace(/^\+/, "");
  let local: string | null = null;
  if (/^03\d{9}$/.test(digits)) {
    local = digits;
  } else if (/^923\d{9}$/.test(digits)) {
    local = `0${digits.slice(2)}`;
  }
  return local;
}

export function isValidPkMobile(raw: string): boolean {
  return normalizePkMobile(raw) !== null;
}

/** wa.me form (no leading zero, country code first). */
export function toWaMe(mobile: string): string | null {
  const local = normalizePkMobile(mobile);
  return local ? `92${local.slice(1)}` : null;
}
