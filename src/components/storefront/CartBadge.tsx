"use client";

import { useCart } from "@/components/cart/use-cart";

/**
 * Cart item-count badge for the storefront header (M3). Renders
 * nothing until the guest cart has been read from localStorage, and
 * nothing at all when the cart is empty.
 */
export default function CartBadge() {
  const { count, ready } = useCart();
  if (!ready || count === 0) {
    return null;
  }
  return (
    <span
      aria-label={`${count} items in cart`}
      className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center bg-black px-1 text-[11px] font-medium text-white"
    >
      {count}
    </span>
  );
}
