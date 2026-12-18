"use server";

import { sanitizeCart, type CartItem } from "@/lib/cart";
import { computeTotals } from "@/lib/shipping";
import { getCurrentUser } from "@/server/auth/session";
import { AuthError } from "@/server/auth/permissions";
import * as orders from "@/server/services/orders";
import * as payments from "@/server/services/payments";
import { formatPublicOrderId } from "@/lib/order-machine";
import type { Address, PaymentMethod } from "@prisma/client";

export interface CheckoutLine {
  variantId: string;
  productName: string;
  variantLabel: string;
  /** Charged unit price, discount applied. */
  pricePaisa: number;
  /** Unit price before discount, for the struck through display. */
  originalPricePaisa: number;
  discountPercent: number;
  qty: number;
  availableQty: number;
  available: boolean;
}

export interface CheckoutData {
  needsLogin: boolean;
  guestAllowed: boolean;
  user: { name: string; email: string } | null;
  addresses: Address[];
  lines: CheckoutLine[];
  methods: Array<{ method: PaymentMethod; label: string }>;
  codFeePaisa: number;
  freeDeliveryThresholdPaisa: number | null;
}

/**
 * Checkout bootstrap (FR-CHK-1, FR-CHK-5): resolves the browser cart
 * against server truth, starts the 15-minute stock reservation for this
 * checkout id, and returns everything the form needs. Guests are sent
 * to login unless the Super Admin enabled guest checkout (FR-CHK-2).
 */
export async function loadCheckoutAction(
  items: CartItem[],
  checkoutId: string,
): Promise<CheckoutData> {
  const user = await getCurrentUser();
  const settings = await orders.getCheckoutSettings();
  if (!user && !settings.allowGuestCheckout) {
    return {
      needsLogin: true,
      guestAllowed: false,
      user: null,
      addresses: [],
      lines: [],
      methods: [],
      codFeePaisa: settings.codFeePaisa,
      freeDeliveryThresholdPaisa: settings.freeDeliveryThresholdPaisa,
    };
  }
  const clean = sanitizeCart(items);
  let lines: CheckoutLine[] = [];
  if (clean.length > 0) {
    await orders.reserveStock(checkoutId, clean);
    const { getVariantDetails } = await import("@/server/services/catalog");
    const details = await getVariantDetails(clean.map((i) => i.variantId));
    lines = await Promise.all(
      clean.map(async (item, i) => {
        const d = details[i];
        return {
          variantId: item.variantId,
          productName: d.productName,
          variantLabel: [d.colour, d.size].filter(Boolean).join(" / ") || "Standard",
          pricePaisa: d.pricePaisa,
          originalPricePaisa: d.originalPricePaisa,
          discountPercent: d.discountPercent,
          qty: item.qty,
          availableQty: await orders.availableFor(d, checkoutId),
          available: d.available,
        };
      }),
    );
  }
  return {
    needsLogin: false,
    guestAllowed: settings.allowGuestCheckout,
    user: user ? { name: user.name, email: user.email } : null,
    addresses: user ? await orders.listAddresses(user.id) : [],
    lines,
    methods: payments
      .enabledMethods(settings.raw)
      .map((p) => ({ method: p.method, label: p.label })),
    codFeePaisa: settings.codFeePaisa,
    freeDeliveryThresholdPaisa: settings.freeDeliveryThresholdPaisa,
  };
}

/** Live shipping quote as the customer types city/province (FR-CHK-4). */
export async function quoteAction(input: {
  items: CartItem[];
  city: string;
  province: string;
  paymentMethod: PaymentMethod;
}): Promise<{ subtotalPaisa: number; shippingPaisa: number; codFeePaisa: number; totalPaisa: number }> {
  const clean = sanitizeCart(input.items);
  const { getVariantDetails } = await import("@/server/services/catalog");
  const details = await getVariantDetails(clean.map((i) => i.variantId));
  const settings = await orders.getCheckoutSettings();
  const zones = await orders.listZones();
  return computeTotals({
    lines: clean.map((item, i) => ({ pricePaisa: details[i].pricePaisa, qty: item.qty })),
    zones,
    city: input.city,
    province: input.province,
    paymentMethod: input.paymentMethod,
    codFeePaisa: settings.codFeePaisa,
    freeDeliveryThresholdPaisa: settings.freeDeliveryThresholdPaisa,
  });
}

export interface PlaceOrderPayload {
  items: CartItem[];
  checkoutId: string;
  name: string;
  email: string;
  mobile: string;
  line: string;
  city: string;
  province: string;
  note: string;
  saveAddress: boolean;
  paymentMethod: PaymentMethod;
}

export async function placeOrderAction(
  payload: PlaceOrderPayload,
): Promise<{ ok: true; orderId: string; publicId: string } | { ok: false; error: string }> {
  try {
    const user = await getCurrentUser();
    const clean = sanitizeCart(payload.items);
    const order = await orders.placeOrder({
      userId: user?.id ?? null,
      checkoutId: payload.checkoutId,
      lines: clean,
      address: {
        name: payload.name,
        email: payload.email || null,
        mobile: payload.mobile,
        line: payload.line,
        city: payload.city,
        province: payload.province,
        note: payload.note || null,
      },
      paymentMethod: payload.paymentMethod,
      saveAddress: payload.saveAddress,
    });
    return { ok: true, orderId: order.id, publicId: formatPublicOrderId(order) };
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, error: error.message };
    return { ok: false, error: "Something went wrong placing your order. Please try again." };
  }
}
