"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  CART_STORAGE_KEY,
  addItem,
  cartCount,
  removeItem,
  sanitizeCart,
  setQty,
  type Cart,
} from "@/lib/cart";

/**
 * Guest cart hook (M3). The cart itself is the pure data in
 * src/lib/cart.ts; localStorage is the external store and React reads
 * it through useSyncExternalStore. Writes dispatch a window event
 * (same tab) and the `storage` event covers other tabs.
 */

const CART_EVENT = "gade-cart-changed";
const EMPTY_CART: Cart = [];

let cachedRaw: string | null = null;
let cachedCart: Cart = EMPTY_CART;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(CART_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): Cart {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    if (!raw) {
      cachedCart = EMPTY_CART;
    } else {
      try {
        cachedCart = sanitizeCart(JSON.parse(raw));
      } catch {
        cachedCart = EMPTY_CART;
      }
    }
  }
  return cachedCart;
}

function getServerSnapshot(): Cart {
  return EMPTY_CART;
}

function subscribe(callback: () => void): () => void {
  window.addEventListener(CART_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CART_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function writeCart(cart: Cart): void {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  } catch {
    // Storage full/blocked: the write is dropped; the next read
    // falls back to whatever is stored.
  }
  window.dispatchEvent(new Event(CART_EVENT));
}

function isHydrated(): boolean {
  return true;
}
function isNotHydrated(): boolean {
  return false;
}

export interface UseCart {
  items: Cart;
  count: number;
  /** False during SSR/first paint, true once localStorage is readable. */
  ready: boolean;
  add: (variantId: string, qty: number, stock?: number) => void;
  remove: (variantId: string) => void;
  setQuantity: (variantId: string, qty: number, stock?: number) => void;
  clear: () => void;
}

export function useCart(): UseCart {
  const items = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const ready = useSyncExternalStore(subscribe, isHydrated, isNotHydrated);

  const add = useCallback(
    (variantId: string, qty: number, stock?: number) =>
      writeCart(addItem(getSnapshot(), variantId, qty, stock)),
    [],
  );
  const remove = useCallback(
    (variantId: string) => writeCart(removeItem(getSnapshot(), variantId)),
    [],
  );
  const setQuantity = useCallback(
    (variantId: string, qty: number, stock?: number) =>
      writeCart(setQty(getSnapshot(), variantId, qty, stock)),
    [],
  );
  const clear = useCallback(() => writeCart(EMPTY_CART), []);

  return { items, count: cartCount(items), ready, add, remove, setQuantity, clear };
}
