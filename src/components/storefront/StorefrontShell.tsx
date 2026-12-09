import type { ReactNode } from "react";
import { getBrand } from "@/server/services/brand";
import * as catalog from "@/server/services/catalog";
import StoreHeader from "./StoreHeader";
import StoreFooter from "./StoreFooter";
import WhatsAppFloat from "./WhatsAppFloat";

/**
 * Storefront chrome (M3): header + footer around shop and cart pages.
 * The Coming Soon page at `/` does NOT use this shell — its chrome is
 * locked by FR-P1.
 */
export default async function StorefrontShell({
  children,
}: Readonly<{ children: ReactNode }>) {
  const brand = await getBrand();
  const categories = await catalog.listCategories();
  return (
    <div className="fade-in flex min-h-screen flex-col bg-light-grey text-charcoal">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-black focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <StoreHeader brand={brand} categories={categories} />
      <main id="content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-10 sm:py-8">
        {children}
      </main>
      <StoreFooter brand={brand} />
      <WhatsAppFloat brand={brand} />
    </div>
  );
}
