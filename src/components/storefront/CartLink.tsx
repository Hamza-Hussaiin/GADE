"use client";

import Link from "next/link";
import { BagIcon } from "@/components/icons";
import { useCart } from "@/components/cart/use-cart";
import CartBadge from "./CartBadge";

/**
 * Header bag link (audit MIN-17): the accessible name carries the
 * item count ("Your bag, 3 items") — a static aria-label on the link
 * previously swallowed the badge's count for screen readers.
 */
export default function CartLink({ className }: { className?: string }) {
  const { count, ready } = useCart();
  const label =
    ready && count > 0
      ? `Your bag, ${count} item${count === 1 ? "" : "s"}`
      : "Your bag";
  return (
    <Link href="/cart" aria-label={label} className={className}>
      <BagIcon className="h-5 w-5" />
      <CartBadge />
    </Link>
  );
}
