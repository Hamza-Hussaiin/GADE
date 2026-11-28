/**
 * Guest cart — pure logic (M3, TRACK.md visitor flow step 5).
 *
 * The cart lives in the browser (localStorage, key "gade-cart") and
 * stores ONLY variant ids and quantities — never prices. Prices and
 * stock are re-validated on the server whenever the cart is shown or
 * checked out, because the browser's numbers are never trusted.
 *
 * Every function here is pure and returns a new cart; the React hook
 * in src/components/cart/use-cart.ts persists the result. `stock` is
 * optional everywhere: when the caller knows a variant's current
 * stock, quantities are capped at it; when it does not, the quantity
 * stands and the server validation remains the authority.
 */

export interface CartItem {
  variantId: string;
  qty: number;
}

export type Cart = CartItem[];

/** localStorage key for the guest cart. */
export const CART_STORAGE_KEY = "gade-cart";

function capQty(qty: number, stock?: number): number {
  const floored = Math.max(0, Math.floor(qty));
  if (stock === undefined) {
    return floored;
  }
  return Math.min(floored, Math.max(0, Math.floor(stock)));
}

/** Add `qty` of a variant, merging with any existing line. Pure. */
export function addItem(
  cart: Cart,
  variantId: string,
  qty: number,
  stock?: number,
): Cart {
  const existing = cart.find((item) => item.variantId === variantId);
  const merged = capQty((existing?.qty ?? 0) + qty, stock);
  if (merged <= 0) {
    return removeItem(cart, variantId);
  }
  if (existing) {
    return cart.map((item) =>
      item.variantId === variantId ? { ...item, qty: merged } : item,
    );
  }
  return [...cart, { variantId, qty: merged }];
}

/** Remove a variant's line entirely. Pure. */
export function removeItem(cart: Cart, variantId: string): Cart {
  return cart.filter((item) => item.variantId !== variantId);
}

/** Set a line's quantity (0 or less removes the line). Pure. */
export function setQty(
  cart: Cart,
  variantId: string,
  qty: number,
  stock?: number,
): Cart {
  const next = capQty(qty, stock);
  if (next <= 0) {
    return removeItem(cart, variantId);
  }
  if (!cart.some((item) => item.variantId === variantId)) {
    return [...cart, { variantId, qty: next }];
  }
  return cart.map((item) =>
    item.variantId === variantId ? { ...item, qty: next } : item,
  );
}

/** Total number of units in the cart (the header badge number). Pure. */
export function cartCount(cart: Cart): number {
  return cart.reduce((sum, item) => sum + Math.max(0, item.qty), 0);
}

/**
 * Merge two carts (guest cart into the account cart at login, TRACK
 * flow step 5): duplicates combine, and when `stockByVariantId` is
 * provided quantities are capped by current stock. Pure.
 */
export function mergeCarts(
  base: Cart,
  incoming: Cart,
  stockByVariantId?: ReadonlyMap<string, number>,
): Cart {
  let merged = base;
  for (const item of incoming) {
    merged = addItem(
      merged,
      item.variantId,
      item.qty,
      stockByVariantId?.get(item.variantId),
    );
  }
  return merged;
}

/** Parse an untrusted value (localStorage JSON) into a clean cart. Pure. */
export function sanitizeCart(value: unknown): Cart {
  if (!Array.isArray(value)) {
    return [];
  }
  const items: CartItem[] = [];
  for (const entry of value) {
    if (
      typeof entry === "object" &&
      entry !== null &&
      "variantId" in entry &&
      "qty" in entry &&
      typeof (entry as { variantId: unknown }).variantId === "string" &&
      typeof (entry as { qty: unknown }).qty === "number"
    ) {
      const qty = Math.floor((entry as { qty: number }).qty);
      const variantId = (entry as { variantId: string }).variantId;
      if (variantId !== "" && qty > 0) {
        const existing = items.find((item) => item.variantId === variantId);
        if (existing) {
          existing.qty += qty;
        } else {
          items.push({ variantId, qty });
        }
      }
    }
  }
  return items;
}
