import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NO_INDEX_ROBOTS } from "@/lib/seo";
import StorefrontShell from "@/components/storefront/StorefrontShell";

export const metadata: Metadata = {
  title: "Checkout",
  robots: NO_INDEX_ROBOTS,
};

/** Checkout routes chrome — same storefront shell as shop/cart. */
export default function CheckoutLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <StorefrontShell>{children}</StorefrontShell>;
}
