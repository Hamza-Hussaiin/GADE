"use server";

import { sanitizeCart, type CartItem } from "@/lib/cart";
import * as catalog from "@/server/services/catalog";
import type { VariantDetail } from "@/server/services/catalog";

/**
 * Cart validation (M3, TRACK.md visitor flow step 5). The browser
 * cart holds only variant ids + quantities; this action resolves them
 * against the server's current price and stock, because browser-side
 * numbers are never trusted. Lines for missing/inactive variants come
 * back `available: false` and the cart page flags them for removal.
 */
export async function validateCartAction(
  items: CartItem[],
): Promise<Array<VariantDetail & { qty: number }>> {
  const clean = sanitizeCart(items);
  const details = await catalog.getVariantDetails(
    clean.map((item) => item.variantId),
  );
  return clean.map((item, index) => ({
    ...details[index],
    qty: item.qty,
  }));
}
