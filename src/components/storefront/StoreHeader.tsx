import Link from "next/link";
import type { BrandData } from "@/server/services/brand";
import type { CatalogCategory } from "@/server/services/catalog";
import BrandLogo from "@/components/brand/BrandLogo";
import { SearchIcon, UserIcon } from "@/components/icons";
import CartLink from "./CartLink";

/**
 * Storefront header (M3, redesigned 2026-11-29). Shop pages only, NOT
 * the Coming Soon page (whose header is locked by FR-P1-2). Slim bar:
 * nav left, logo centred, icon actions right (search, account, bag
 * with the cart count badge). On mobile the logo sits left, the icons
 * stay right, and the nav drops to a compact second row. No plain
 * underlined text links: nav items use the animated underline from
 * globals.css and actions are proper icon buttons.
 */
export default function StoreHeader({
  brand,
  categories,
}: {
  brand: BrandData;
  categories: CatalogCategory[];
}) {
  const roots = categories.filter((c) => c.parentId === null && c.isActive);
  // Owner rule (2026-12-03): the domain must LAND on Coming Soon, so
  // while the phase is coming_soon the Home link and the logo point
  // to /home (the storefront home under its own address, reachable
  // after logging in or with the preview cookie). Once the phase is
  // live, `/` itself is the storefront home and they point there.
  const homeHref = brand.phase === "live" ? "/" : "/home";
  const iconButtonClass =
    "relative flex h-11 w-11 items-center justify-center text-charcoal transition-colors duration-200 hover:text-black";
  return (
    <header>
      {/* Only the top bar sticks (owner mobile pass, 2026-12-10): the
          mobile nav row scrolls away instead of eating a second
          sticky strip of the phone screen. */}
      <div className="sticky top-0 z-40 border-b border-charcoal/15 bg-white/95 backdrop-blur-sm">
      <div className="relative mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-2 sm:gap-3 sm:px-10 sm:py-2.5">
        <nav aria-label="Shop" className="hidden flex-1 items-center gap-6 md:flex">
          <Link
            href={homeHref}
            className="nav-link text-[11px] font-semibold tracking-[0.18em] text-black uppercase"
          >
            Home
          </Link>
          <Link
            href="/shop"
            className="nav-link text-[11px] font-semibold tracking-[0.18em] text-black uppercase"
          >
            Shop
          </Link>
          {roots.map((category) => (
            <Link
              key={category.id}
              href={`/shop?category=${category.slug}`}
              className="nav-link text-[11px] font-semibold tracking-[0.18em] text-charcoal uppercase hover:text-black"
            >
              {category.name}
            </Link>
          ))}
        </nav>

        <Link
          href={homeHref}
          aria-label="GADE home"
          className="shrink-0 md:absolute md:left-1/2 md:-translate-x-1/2"
        >
          <BrandLogo logoSrc={brand.logoSrc} tone="dark" priority className="h-7 sm:h-8" />
        </Link>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link href="/shop" aria-label="Browse the shop" className={iconButtonClass}>
            <SearchIcon className="h-5 w-5" />
          </Link>
          <Link href="/account" aria-label="Your account" className={iconButtonClass}>
            <UserIcon className="h-5 w-5" />
          </Link>
          <CartLink className={iconButtonClass} />
        </div>
      </div>

      </div>
      <nav aria-label="Shop (mobile)" className="border-b border-charcoal/15 bg-white md:hidden">
        <ul className="mx-auto flex w-full max-w-6xl items-center gap-1 overflow-x-auto px-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <li className="shrink-0">
            <Link
              href={homeHref}
              className="block px-2 py-3 text-[11px] font-semibold tracking-[0.18em] whitespace-nowrap text-black uppercase"
            >
              Home
            </Link>
          </li>
          <li className="shrink-0">
            <Link
              href="/shop"
              className="block px-2 py-3 text-[11px] font-semibold tracking-[0.18em] whitespace-nowrap text-black uppercase"
            >
              Shop
            </Link>
          </li>
          {roots.map((category) => (
            <li key={category.id} className="shrink-0">
              <Link
                href={`/shop?category=${category.slug}`}
                className="block px-2 py-3 text-[11px] font-semibold tracking-[0.18em] whitespace-nowrap text-charcoal uppercase"
              >
                {category.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
