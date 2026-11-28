import Link from "next/link";
import * as catalog from "@/server/services/catalog";
import ProductCard from "./ProductCard";
import StorefrontShell from "./StorefrontShell";

/**
 * Storefront home (M3) — rendered at `/` only when the site phase is
 * `live`. A simple monochrome hero (logo + the locked tagline + Shop
 * now) over the New arrivals grid. While the phase is `coming_soon`,
 * `/` renders the Phase 1 Coming Soon page instead (src/app/page.tsx).
 */
export default async function StoreHome() {
  const arrivals = (await catalog.listProducts({ sort: "newest" })).slice(0, 8);
  const categories = (await catalog.listCategories()).filter(
    (c) => c.parentId === null && c.isActive,
  );

  return (
    <StorefrontShell>
      <section
        aria-label="Welcome to GADE"
        className="rise flex flex-col items-center bg-black px-5 py-16 text-center sm:py-24"
      >
        <p className="text-[11px] font-semibold tracking-[0.4em] text-light-grey uppercase">
          GADE — Everyday essentials
        </p>
        <h2 className="mt-5 text-5xl leading-none font-extrabold tracking-tight text-white uppercase sm:text-7xl">
          More for less.
        </h2>
        <p className="mt-5 max-w-xl text-base font-normal tracking-wide text-light-grey sm:text-lg">
          {"Quality you'd expect. Prices you'll appreciate."}
        </p>
        <Link
          href="/shop"
          className="mt-9 inline-block bg-white px-8 py-3.5 text-xs font-semibold tracking-[0.2em] text-black uppercase transition-opacity duration-200 hover:opacity-85"
        >
          Shop now
        </Link>
      </section>

      {categories.length > 0 ? (
        <section aria-label="Shop by category" className="mt-10">
          <ul className="grid grid-cols-2 gap-4">
            {categories.map((category) => (
              <li key={category.id}>
                <Link
                  href={`/shop?category=${category.slug}`}
                  className="lift flex items-center justify-between border border-charcoal/15 bg-white px-6 py-8 hover:border-black"
                >
                  <span className="text-lg font-extrabold tracking-tight text-black uppercase sm:text-xl">
                    {category.name}
                  </span>
                  <span aria-hidden="true" className="text-charcoal">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section
        aria-label="Why GADE"
        className="mt-10 grid gap-px border border-charcoal/20 bg-charcoal/20 text-center sm:grid-cols-3"
      >
        {[
          ["Cash on Delivery", "Pay at your door, anywhere in Pakistan"],
          ["Easy returns", "Size exchanges and returns within 7 days"],
          ["Nationwide delivery", "Flat, honest shipping — no surprises"],
        ].map(([title, text]) => (
          <div key={title} className="bg-white px-4 py-5">
            <p className="text-sm font-semibold tracking-wide text-black uppercase">{title}</p>
            <p className="mt-1 text-xs text-medium-grey">{text}</p>
          </div>
        ))}
      </section>

      <section aria-label="New arrivals" className="mt-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.3em] text-medium-grey uppercase">
              Just landed
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-black sm:text-3xl">
              New arrivals
            </h2>
          </div>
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
          <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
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
