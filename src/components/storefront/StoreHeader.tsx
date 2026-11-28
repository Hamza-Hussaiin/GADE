import Link from "next/link";
import type { BrandData } from "@/server/services/brand";
import type { CatalogCategory } from "@/server/services/catalog";
import BrandLogo from "@/components/brand/BrandLogo";
import CartBadge from "./CartBadge";

/**
 * Storefront header (M3) — shop pages only, NOT the Coming Soon page
 * (whose header is locked to logo + WhatsApp by FR-P1-2). Logo left;
 * nav (Shop + root categories), search, account and cart right.
 */
export default function StoreHeader({
  brand,
  categories,
}: {
  brand: BrandData;
  categories: CatalogCategory[];
}) {
  const roots = categories.filter((c) => c.parentId === null && c.isActive);
  return (
    <header className="sticky top-0 z-40 border-b border-charcoal/15 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-7 gap-y-3 px-5 py-3.5 sm:px-10">
        <Link href="/" aria-label="GADE home">
          <BrandLogo logoSrc={brand.logoSrc} priority className="h-9 sm:h-10" />
        </Link>
        <nav aria-label="Shop" className="order-3 w-full sm:order-2 sm:w-auto">
          <ul className="flex flex-wrap gap-x-6 gap-y-1 text-[11px] font-semibold tracking-[0.18em] uppercase">
            <li>
              <Link
                href="/shop"
                className="nav-link text-black"
              >
                Shop
              </Link>
            </li>
            {roots.map((category) => (
              <li key={category.id}>
                <Link
                  href={`/shop?category=${category.slug}`}
                  className="text-charcoal underline-offset-4 hover:text-black hover:underline"
                >
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="order-2 ml-auto flex items-center gap-6 text-[11px] font-semibold tracking-[0.18em] uppercase sm:order-3">
          <Link
            href="/shop"
            className="nav-link text-charcoal hover:text-black"
          >
            Search
          </Link>
          <Link
            href="/account"
            className="nav-link text-charcoal hover:text-black"
          >
            Account
          </Link>
          <Link
            href="/cart"
            className="nav-link relative text-black"
          >
            Cart
            <CartBadge />
          </Link>
        </div>
      </div>
    </header>
  );
}
