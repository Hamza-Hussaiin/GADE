"use server";

import { sanitizeCart, type CartItem } from "@/lib/cart";
import * as catalog from "@/server/services/catalog";
import type { VariantDetail } from "@/server/services/catalog";
import { getCurrentUser } from "@/server/auth/session";

/**
 * Cart validation (M3, TRACK.md visitor flow step 5). The browser
 * cart holds only variant ids + quantities; this action resolves them
 * against the server's current price and stock, because browser-side
 * numbers are never trusted. Lines for missing/inactive variants come
 * back `available: false` and the cart page flags them for removal.
 * `canSeeStock` tells the page whether the viewer is an admin or a
 * staff member: exact stock counts are shown to them only (owner
 * request, 2026-12-04); the lines themselves always carry the true
 * stock because the totals and quantity caps are computed from it.
 */
export async function validateCartAction(
  items: CartItem[],
): Promise<{
  lines: Array<VariantDetail & { qty: number }>;
  canSeeStock: boolean;
}> {
  const clean = sanitizeCart(items);
  const details = await catalog.getVariantDetails(
    clean.map((item) => item.variantId),
  );
  const user = await getCurrentUser();
  return {
    lines: clean.map((item, index) => ({
      ...details[index],
      qty: item.qty,
    })),
    canSeeStock: Boolean(user && user.role !== "customer"),
  };
}
