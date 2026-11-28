import type { PaymentMethod } from "@prisma/client";

/**
 * Payment providers behind an interface (FR-CHK-13).
 *
 * Launch decision (owner, 2026-11-29): COD only; online payments arrive
 * in M5. Adding Easypaisa / JazzCash / a card aggregator later means
 * implementing this interface and flipping its admin toggle — checkout
 * and order code do not change (FR-CHK-7, FR-CHK-8).
 *
 * A provider either completes immediately (COD: nothing to collect
 * online, the order starts `pending`/`unpaid` and staff confirm by
 * phone or WhatsApp, FR-CHK-12) or returns a hosted-page redirect
 * (online methods in M5 — GADE never sees card data, FR-CHK-8, and the
 * signed webhook is the source of truth for success, FR-CHK-9).
 */
export interface PaymentProvider {
  method: PaymentMethod;
  /** Shown at checkout when the method's admin toggle is on. */
  label: string;
  begin(input: {
    orderNumber: string;
    totalPaisa: number;
  }): Promise<{ kind: "complete" } | { kind: "redirect"; url: string }>;
}

const codProvider: PaymentProvider = {
  method: "cod",
  label: "Cash on Delivery",
  async begin() {
    return { kind: "complete" };
  },
};

const PROVIDERS: ReadonlyArray<PaymentProvider> = [codProvider];

export function getProvider(method: PaymentMethod): PaymentProvider | null {
  return PROVIDERS.find((p) => p.method === method) ?? null;
}

/** Site-setting keys that toggle each method at checkout (FR-CHK-7). */
export const PAYMENT_TOGGLE_KEYS: Record<PaymentMethod, string> = {
  cod: "pay.cod_enabled",
  easypaisa: "pay.easypaisa_enabled",
  jazzcash: "pay.jazzcash_enabled",
  card: "pay.card_enabled",
};

export function enabledMethods(
  settings: Readonly<Record<string, unknown>>,
): PaymentProvider[] {
  return PROVIDERS.filter((p) => {
    const value = settings[PAYMENT_TOGGLE_KEYS[p.method]];
    // COD defaults ON (launch method); every online method defaults OFF
    // until its provider lands in M5 and the Super Admin enables it.
    return p.method === "cod" ? value !== false : value === true;
  });
}
