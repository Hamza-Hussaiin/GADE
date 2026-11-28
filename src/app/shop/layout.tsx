import type { ReactNode } from "react";
import StorefrontShell from "@/components/storefront/StorefrontShell";

/** Shop routes chrome (M3) — see StorefrontShell. */
export default function ShopLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <StorefrontShell>{children}</StorefrontShell>;
}
