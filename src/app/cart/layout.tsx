import type { ReactNode } from "react";
import StorefrontShell from "@/components/storefront/StorefrontShell";

/** Cart route chrome (M3) — same storefront shell as the shop. */
export default function CartLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <StorefrontShell>{children}</StorefrontShell>;
}
