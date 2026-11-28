import type { ReactNode } from "react";
import StorefrontShell from "@/components/storefront/StorefrontShell";

/** Account routes chrome — same storefront shell as shop/cart. */
export default function AccountLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <StorefrontShell>{children}</StorefrontShell>;
}
