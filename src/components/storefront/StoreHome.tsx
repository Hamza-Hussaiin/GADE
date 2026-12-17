import Image from "next/image";
import Link from "next/link";
import * as catalog from "@/server/services/catalog";
import { getBrand } from "@/server/services/brand";
import { getCardRatings } from "@/server/services/reviews";
import {
  BanknoteIcon,
  ReturnsIcon,
  TruckIcon,
} from "@/components/icons";
import ProductCard from "./ProductCard";
import StorefrontShell from "./StorefrontShell";

/**
 * Storefront home (M3, redesigned 2026-11-29). Rendered at `/` only
 * when the site phase is `live`; while `coming_soon`, `/` renders the
 * Phase 1 Coming Soon page instead (src/app/page.tsx). Editorial
 * split hero: quiet white type block beside the hanger photograph,
 * then compact category tiles, an icon trust strip, and New arrivals.
 * On mobile the hero leads with a shorter photograph over a compact
 * type block (owner request, 2026-12-03) instead of the tall stack.
 */
export default async function StoreHome() {
  const brand = await getBrand();
  const arrivals = (await catalog.listProducts({ sort: "newest" })).slice(0, 8);
  const cardRatings = await getCardRatings(arrivals.map((p) => p.id));
  const categories = (await catalog.listCategories()).filter(
    (c) => c.parentId === null && c.isActive,
  );

  const tileImage = (slug: string): string | null => {
    const fromCatalog = arrivals.find(
      (product) => product.category.slug === slug && product.images[0],
    );
    if (fromCatalog?.images[0]) return fromCatalog.images[0].url;
    if (slug === "clothing") return "/products/essential-crew-neck-tee.png";
    if (slug === "accessories") return "/products/canvas-tote-bag.png";
    return null;
  };

  return (
    <StorefrontShell>
      <section
        aria-label="Welcome to GADE"
        className="rise grid overflow-hidden border border-charcoal/15 bg-white lg:grid-cols-2"
      >
        <div className="order-2 flex flex-col justify-center px-5 py-6 sm:px-10 sm:py-14 lg:order-1">
          <h1>
            <span className="block text-[11px] font-semibold tracking-[0.35em] text-medium-grey uppercase">
              GADE clothing in Pakistan
            </span>
            <span className="mt-3 block text-[34px] leading-[0.98] font-extrabold tracking-tight text-black uppercase sm:mt-4 sm:text-7xl">
              More for less.
            </span>
          </h1>
          <p className="mt-3 max-w-md text-[15px] leading-6 text-charcoal sm:mt-4 sm:text-base sm:leading-7">
            {brand.heroText}
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:mt-7 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            <Link
              href="/shop"
              className="inline-flex min-h-11 items-center justify-center bg-black px-7 py-3 text-xs font-semibold tracking-[0.18em] text-white uppercase transition-opacity duration-200 hover:opacity-80 sm:justify-start"
            >
              Shop GADE clothing
            </Link>
            <Link
              href="/shop?category=clothing"
              className="nav-link px-1 py-2 text-center text-xs font-semibold tracking-[0.18em] text-black uppercase sm:text-left"
            >
              Shop clothing
            </Link>
          </div>
        </div>
        <div className="relative order-1 h-52 sm:h-80 lg:order-2 lg:h-auto lg:min-h-full">
          <Image
            src={brand.heroImageUrl}
            alt="Black, white and grey clothing on a rail"
            fill
            priority
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover"
          />
        </div>
      </section>

      {brand.homeVideoUrl ? (
        <section aria-label="GADE film" className="rise mt-8">
          <video
            src={brand.homeVideoUrl}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            aria-label="GADE home video"
            className="aspect-video w-full border border-charcoal/15 bg-black object-cover"
          />
        </section>
      ) : null}

      {categories.length > 0 ? (
        <section aria-label="Shop by category" className="mt-8">
          <ul className="grid grid-cols-2 gap-3">
            {categories.map((category) => (
              <li key={category.id}>
                <Link
                  href={`/shop?category=${category.slug}`}
                  aria-label={`Shop ${category.name} at GADE`}
                  className="lift group relative block h-28 overflow-hidden bg-black sm:h-40"
                >
                  {tileImage(category.slug) ? (
                    <Image
                      src={tileImage(category.slug) as string}
                      alt={`${category.name} at GADE`}
                      fill
                      sizes="(min-width: 640px) 50vw, 50vw"
                      className="object-cover opacity-80 transition-all duration-200 group-hover:scale-[1.03] group-hover:opacity-70"
                    />
                  ) : null}
                  <span className="absolute inset-x-0 bottom-0 flex items-center bg-black/55 px-3 py-2.5 sm:px-5 sm:py-3">
                    <span className="truncate text-[13px] font-bold tracking-wide text-white uppercase sm:text-base">
                      {category.name}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section
        aria-label="Why GADE"
        className="mt-8 grid gap-px border border-charcoal/15 bg-charcoal/15 sm:grid-cols-3"
      >
        {[
          {
            Icon: BanknoteIcon,
            title: "Cash on delivery",
            text: "Pay at your door, anywhere in Pakistan",
          },
          {
            Icon: ReturnsIcon,
            title: "Easy returns",
            text: "Size exchanges and returns within 7 days",
          },
          {
            Icon: TruckIcon,
            title: "Nationwide delivery",
            text: "Flat, honest shipping with no surprises",
          },
        ].map(({ Icon, title, text }) => (
          <div key={title} className="flex items-start gap-3.5 bg-white px-4 py-3 sm:px-5 sm:py-4">
            <Icon className="mt-0.5 h-6 w-6 shrink-0 text-black" />
            <div>
              <p className="text-[13px] font-semibold tracking-wide text-black uppercase">
                {title}
              </p>
              <p className="mt-0.5 text-xs leading-5 text-medium-grey">{text}</p>
            </div>
          </div>
        ))}
      </section>

      <section aria-label="New arrivals" className="mt-10 sm:mt-12">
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
            className="py-1 text-xs font-semibold tracking-[0.15em] text-black uppercase transition-opacity duration-200 hover:opacity-70"
          >
            View all GADE products
          </Link>
        </div>
        {arrivals.length === 0 ? (
          <p className="mt-4 text-sm text-medium-grey">
            New products are on their way. Check back soon.
          </p>
        ) : (
          <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-8 sm:mt-6 sm:gap-x-4 sm:gap-y-10 lg:grid-cols-4">
            {arrivals.map((product) => (
              <li key={product.id}>
                <ProductCard
                  product={product}
                  rating={cardRatings.get(product.id) ?? null}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

    </StorefrontShell>
  );
}
