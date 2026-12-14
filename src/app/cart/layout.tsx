import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NO_INDEX_ROBOTS } from "@/lib/seo";
import StorefrontShell from "@/components/storefront/StorefrontShell";

export const metadata: Metadata = {
  title: "Your cart",
  robots: NO_INDEX_ROBOTS,
};

/** Cart route chrome (M3) — same storefront shell as the shop. */
export default function CartLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <StorefrontShell>{children}</StorefrontShell>;
}
