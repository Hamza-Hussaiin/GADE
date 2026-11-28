import Image from "next/image";
import Link from "next/link";
import * as catalog from "@/server/services/catalog";
import {
  ArrowRightIcon,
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
 */
export default async function StoreHome() {
  const arrivals = (await catalog.listProducts({ sort: "newest" })).slice(0, 8);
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
        <div className="flex flex-col justify-center px-6 py-10 sm:px-10 sm:py-14">
          <p className="text-[11px] font-semibold tracking-[0.35em] text-medium-grey uppercase">
            GADE · Everyday essentials
          </p>
          <h2 className="mt-4 text-5xl leading-[0.98] font-extrabold tracking-tight text-black uppercase sm:text-7xl">
            More for less.
          </h2>
          <p className="mt-4 max-w-md text-base leading-7 text-charcoal">
            {"Quality you'd expect. Prices you'll appreciate."} Minimal pieces
            in black, white and grey, made to be worn every day.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <Link
              href="/shop"
              className="inline-flex items-center gap-2.5 bg-black px-7 py-3 text-xs font-semibold tracking-[0.18em] text-white uppercase transition-opacity duration-200 hover:opacity-80"
            >
              Shop now
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
            <Link
              href="/shop?category=clothing"
              className="nav-link text-xs font-semibold tracking-[0.18em] text-black uppercase"
            >
              Clothing
            </Link>
          </div>
        </div>
        <div className="relative min-h-72 sm:min-h-96 lg:min-h-full">
          <Image
            src="/brand/home-hero.png"
            alt="Black, white and grey clothing on a rail"
            fill
            priority
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover"
          />
        </div>
      </section>

      {categories.length > 0 ? (
        <section aria-label="Shop by category" className="mt-8">
          <ul className="grid grid-cols-2 gap-3">
            {categories.map((category) => (
              <li key={category.id}>
                <Link
                  href={`/shop?category=${category.slug}`}
                  className="lift group relative block h-32 overflow-hidden bg-black sm:h-40"
                >
                  {tileImage(category.slug) ? (
                    <Image
                      src={tileImage(category.slug) as string}
                      alt=""
                      fill
                      sizes="(min-width: 640px) 50vw, 50vw"
                      className="object-cover opacity-80 transition-all duration-200 group-hover:scale-[1.03] group-hover:opacity-70"
                    />
                  ) : null}
                  <span className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/55 px-5 py-3">
                    <span className="text-sm font-bold tracking-wide text-white uppercase sm:text-base">
                      {category.name}
                    </span>
                    <ArrowRightIcon className="h-4 w-4 text-white" />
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
          <div key={title} className="flex items-start gap-3.5 bg-white px-5 py-4">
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
            className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.15em] text-black uppercase transition-opacity duration-200 hover:opacity-70"
          >
            View all
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>
        {arrivals.length === 0 ? (
          <p className="mt-4 text-sm text-medium-grey">
            New products are on their way. Check back soon.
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

      <section
        aria-label="Shop the full collection"
        className="mt-14 bg-black px-6 py-12 text-center sm:py-16"
      >
        <p className="text-[11px] font-semibold tracking-[0.35em] text-light-grey uppercase">
          GADE · The full collection
        </p>
        <h2 className="mx-auto mt-3 max-w-2xl text-3xl font-extrabold tracking-tight text-white uppercase sm:text-5xl">
          Everything in black, white and grey
        </h2>
        <Link
          href="/shop"
          className="mt-7 inline-flex items-center gap-2.5 bg-white px-8 py-3.5 text-xs font-semibold tracking-[0.18em] text-black uppercase transition-opacity duration-200 hover:opacity-85"
        >
          Shop all products
          <ArrowRightIcon className="h-4 w-4" />
        </Link>
      </section>
    </StorefrontShell>
  );
}
