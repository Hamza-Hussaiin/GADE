import Link from "next/link";
import type { BrandData } from "@/server/services/brand";
import * as catalog from "@/server/services/catalog";
import BrandLogo from "@/components/brand/BrandLogo";
import ProductCard from "./ProductCard";
import StorefrontShell from "./StorefrontShell";
import { buttonClass } from "@/components/forms";

/**
 * Storefront home (M3) — rendered at `/` only when the site phase is
 * `live`. A simple monochrome hero (logo + the locked tagline + Shop
 * now) over the New arrivals grid. While the phase is `coming_soon`,
 * `/` renders the Phase 1 Coming Soon page instead (src/app/page.tsx).
 */
export default async function StoreHome({ brand }: { brand: BrandData }) {
  const arrivals = (await catalog.listProducts({ sort: "newest" })).slice(0, 8);

  return (
    <StorefrontShell>
      <section
        aria-label="Welcome to GADE"
        className="flex flex-col items-center border border-charcoal/20 bg-white px-5 py-14 text-center"
      >
        <BrandLogo logoSrc={brand.logoSrc} priority className="h-12 sm:h-14" />
        <p className="mt-6 max-w-xl text-lg font-medium tracking-wide text-black sm:text-xl">
          {"Quality you'd expect. Prices you'll appreciate."}
        </p>
        <p className="mt-2 text-sm tracking-[0.35em] text-charcoal uppercase">
          MORE FOR LESS.
        </p>
        <Link href="/shop" className={`${buttonClass} mt-8`}>
          Shop now
        </Link>
      </section>

      <section aria-label="New arrivals" className="mt-12">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-xl font-bold tracking-tight text-black">
            New arrivals
          </h2>
          <Link
            href="/shop"
            className="text-sm text-charcoal underline underline-offset-4 hover:text-black"
          >
            View all
          </Link>
        </div>
        {arrivals.length === 0 ? (
          <p className="mt-4 text-sm text-medium-grey">
            New products are on their way — check back soon.
          </p>
        ) : (
          <ul className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {arrivals.map((product) => (
              <li key={product.id}>
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </StorefrontShell>
  );
}
