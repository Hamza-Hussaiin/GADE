import type { ReactNode } from "react";
import StorefrontShell from "@/components/storefront/StorefrontShell";

/** Checkout routes chrome — same storefront shell as shop/cart. */
export default function CheckoutLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <StorefrontShell>{children}</StorefrontShell>;
}
