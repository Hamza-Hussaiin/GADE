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
    <header className="border-b border-charcoal/40 bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4 sm:px-10">
        <Link href="/" aria-label="GADE home">
          <BrandLogo logoSrc={brand.logoSrc} priority className="h-9 sm:h-10" />
        </Link>
        <nav aria-label="Shop" className="order-3 w-full sm:order-2 sm:w-auto">
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <li>
              <Link
                href="/shop"
                className="font-medium text-black underline-offset-4 hover:underline"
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
        <div className="order-2 ml-auto flex items-center gap-5 text-sm sm:order-3">
          <Link
            href="/shop"
            className="text-charcoal underline-offset-4 hover:text-black hover:underline"
          >
            Search
          </Link>
          <Link
            href="/account"
            className="text-charcoal underline-offset-4 hover:text-black hover:underline"
          >
            Account
          </Link>
          <Link
            href="/cart"
            className="relative font-medium text-black underline-offset-4 hover:underline"
          >
            Cart
            <CartBadge />
          </Link>
        </div>
      </div>
    </header>
  );
}
