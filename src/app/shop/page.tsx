import type { Metadata } from "next";
import Link from "next/link";
import * as catalog from "@/server/services/catalog";
import { getCardRatings } from "@/server/services/reviews";
import type { ProductFilters, ProductSort } from "@/server/services/catalog";
import { parseRupeesToPaisa } from "@/lib/money";
import { inputClass, labelClass, secondaryButtonClass } from "@/components/forms";
import ProductCard from "@/components/storefront/ProductCard";
import {
  GADE_SHOP_DESCRIPTION,
  GADE_SHOP_TITLE,
  NO_INDEX_FOLLOW_ROBOTS,
  buildSeoMetadata,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

const SORTS: Array<{ value: ProductSort; label: string }> = [
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
];

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

/**
 * The shop itself and each real category are indexable landing pages.
 * Search, filter and sort combinations are useful for shoppers but are
 * near-duplicates for search engines, so they canonicalise to the
 * shop or category and stay out of the index while links still count.
 */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const params = await searchParams;
  const categorySlug = first(params.category);
  const categories = await catalog.listCategories();
  const category = categorySlug
    ? categories.find((item) => item.slug === categorySlug && item.isActive)
    : undefined;
  const hasVariantParams = Boolean(
    first(params.q) ||
      first(params.size) ||
      first(params.colour) ||
      first(params.fabric) ||
      first(params.min) ||
      first(params.max) ||
      first(params.availability) ||
      (first(params.sort) && first(params.sort) !== "newest"),
  );
  const path = category
    ? `/shop?category=${encodeURIComponent(category.slug)}`
    : "/shop";

  if (first(params.q)) {
    return buildSeoMetadata({
      title: "Search results · GADE Clothing Pakistan",
      description: GADE_SHOP_DESCRIPTION,
      path,
      robots: NO_INDEX_FOLLOW_ROBOTS,
    });
  }

  return buildSeoMetadata({
    title: category
      ? `${category.name} · GADE Clothing Pakistan`
      : GADE_SHOP_TITLE,
    description: category
      ? `Shop ${category.name.toLowerCase()} from GADE in Pakistan. Minimalist everyday essentials with cash on delivery and nationwide delivery.`
      : GADE_SHOP_DESCRIPTION,
    path,
    robots:
      hasVariantParams || (categorySlug && !category)
        ? NO_INDEX_FOLLOW_ROBOTS
        : undefined,
  });
}

interface FilterFieldsProps {
  p: string;
  topBar?: boolean;
  filters: ProductFilters;
  categories: Awaited<ReturnType<typeof catalog.listCategories>>;
  facets: ReturnType<typeof catalog.productFacets>;
  minRaw: string;
  maxRaw: string;
}

function FilterFields({ p, filters, categories, facets, minRaw, maxRaw, topBar }: FilterFieldsProps) {
  return (
    <>
              <div>
                <label htmlFor={`${p}-q`} className={labelClass}>
                  Search
                </label>
                <input
                  id={`${p}-q`}
                  name="q"
                  defaultValue={filters.search ?? ""}
                  placeholder="Product or category"
                  className={inputClass}
                />
              </div>
              {topBar ? null : (
              <div>
                <label htmlFor={`${p}-category`} className={labelClass}>
                  Category
                </label>
                <select
                  id={`${p}-category`}
                  name="category"
                  defaultValue={filters.category ?? ""}
                  className={inputClass}
                >
                  <option value="">All categories</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.slug}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
              )}
              <div>
                <label htmlFor={`${p}-size`} className={labelClass}>
                  Size
                </label>
                <select
                  id={`${p}-size`}
                  name="size"
                  defaultValue={filters.size ?? ""}
                  className={inputClass}
                >
                  <option value="">All sizes</option>
                  {facets.sizes.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${p}-colour`} className={labelClass}>
                  Colour
                </label>
                <select
                  id={`${p}-colour`}
                  name="colour"
                  defaultValue={filters.colour ?? ""}
                  className={inputClass}
                >
                  <option value="">All colours</option>
                  {facets.colours.map((colour) => (
                    <option key={colour} value={colour}>
                      {colour}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${p}-fabric`} className={labelClass}>
                  Fabric
                </label>
                <select
                  id={`${p}-fabric`}
                  name="fabric"
                  defaultValue={filters.fabric ?? ""}
                  className={inputClass}
                >
                  <option value="">All fabrics</option>
                  {facets.fabrics.map((fabric) => (
                    <option key={fabric} value={fabric}>
                      {fabric}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${p}-min`} className={labelClass}>
                  Min price (PKR)
                </label>
                <input
                  id={`${p}-min`}
                  name="min"
                  inputMode="decimal"
                  defaultValue={minRaw}
                  placeholder="0"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor={`${p}-max`} className={labelClass}>
                  Max price (PKR)
                </label>
                <input
                  id={`${p}-max`}
                  name="max"
                  inputMode="decimal"
                  defaultValue={maxRaw}
                  placeholder="10,000"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor={`${p}-sort`} className={labelClass}>
                  Sort
                </label>
                <select
                  id={`${p}-sort`}
                  name="sort"
                  defaultValue={filters.sort}
                  className={inputClass}
                >
                  {SORTS.map((sort) => (
                    <option key={sort.value} value={sort.value}>
                      {sort.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-end gap-4 max-sm:col-span-2">
                <label className="flex min-h-11 items-center gap-2 text-sm text-charcoal">
                  <input
                    type="checkbox"
                    name="availability"
                    value="in-stock"
                    defaultChecked={filters.inStockOnly}
                    className="h-4 w-4"
                  />
                  In stock only
                </label>
                <button type="submit" className={`${secondaryButtonClass} max-sm:flex-1 max-sm:text-center`}>
                  Apply filters
                </button>
              </div>
    
    </>
  );
}

/**
 * Storefront browse (M3, TRACK.md visitor flow step 3): server-rendered
 * grid with filters carried in URL searchParams and applied by a plain
 * GET form — category, size, colour, fabric, price range, availability,
 * search (name + category) and sort. No login prompt before checkout,
 * and no client JavaScript is required to filter.
 */
export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters: ProductFilters = {
    category: first(params.category) || undefined,
    size: first(params.size) || undefined,
    colour: first(params.colour) || undefined,
    fabric: first(params.fabric) || undefined,
    minPrice: parseRupeesToPaisa(first(params.min)) ?? undefined,
    maxPrice: parseRupeesToPaisa(first(params.max)) ?? undefined,
    inStockOnly: first(params.availability) === "in-stock",
    search: first(params.q) || undefined,
    sort: (SORTS.some((s) => s.value === first(params.sort))
      ? first(params.sort)
      : "newest") as ProductSort,
  };

  const [products, categories, allProducts] = await Promise.all([
    catalog.listProducts(filters),
    catalog.listCategories(),
    catalog.listAllActiveProducts(),
  ]);
  const facets = catalog.productFacets(allProducts);
  // One aggregate query for every card on the page (no per-card
  // queries); products without published reviews get no rating row.
  const cardRatings = await getCardRatings(products.map((p) => p.id));
  const hasFilters = Boolean(
    filters.category ||
      filters.size ||
      filters.colour ||
      filters.fabric ||
      filters.minPrice !== undefined ||
      filters.maxPrice !== undefined ||
      filters.inStockOnly ||
      filters.search,
  );

  const chipParams = (categorySlug: string | null): string => {
    const query = new URLSearchParams();
    if (categorySlug) query.set("category", categorySlug);
    if (filters.search) query.set("q", filters.search);
    if (filters.size) query.set("size", filters.size);
    if (filters.colour) query.set("colour", filters.colour);
    if (filters.fabric) query.set("fabric", filters.fabric);
    if (first(params.min)) query.set("min", first(params.min));
    if (first(params.max)) query.set("max", first(params.max));
    if (filters.inStockOnly) query.set("availability", "in-stock");
    if (filters.sort && filters.sort !== "newest") query.set("sort", filters.sort);
    const text = query.toString();
    return text ? `/shop?${text}` : "/shop";
  };
  const rootCategories = categories.filter((c) => c.parentId === null && c.isActive);
  const chipLinks = [
    { label: "All", href: chipParams(null), active: !filters.category },
    ...rootCategories.map((category) => ({
      label: category.name,
      href: chipParams(category.slug),
      active: filters.category === category.slug,
    })),
  ];
  const selectedCategory = filters.category
    ? categories.find(
        (category) => category.slug === filters.category && category.isActive,
      )
    : undefined;
  const heading = filters.search
    ? "Search results"
    : selectedCategory
      ? selectedCategory.name
      : "Shop GADE clothing";
  const intro = filters.search
    ? `Products matching "${filters.search}" from GADE in Pakistan.`
    : selectedCategory
      ? `Shop ${selectedCategory.name.toLowerCase()} from GADE in Pakistan, with cash on delivery and nationwide delivery.`
      : "Minimalist GADE clothing and accessories, delivered across Pakistan with cash on delivery.";

  return (
    <div>
      <p className="text-[11px] font-semibold tracking-[0.3em] text-medium-grey uppercase">
        GADE clothing · Pakistan
      </p>
      <h1 className="mt-1 text-[26px] font-extrabold tracking-tight text-black sm:text-4xl">
        {heading}
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-charcoal">{intro}</p>
      <p className="mt-1 text-sm text-medium-grey">
        {products.length} {products.length === 1 ? "product" : "products"}
        {hasFilters ? (
          <>
            {" · "}
            <Link href="/shop" className="font-semibold text-black transition-opacity duration-200 hover:opacity-70">
              Clear filters
            </Link>
          </>
        ) : null}
      </p>

      {/* All controls live at the TOP of the list now (owner request
          2026-11-29): category chips first, then one filter bar with
          search, size, colour, fabric, price, sort and availability,
          then the products below at full width. */}
      <nav aria-label="Categories" className="mt-4 flex flex-wrap gap-2 sm:mt-6">
        {chipLinks.map((chip) => (
          <Link
            key={chip.label}
            href={chip.href}
            aria-current={chip.active ? "page" : undefined}
            className={
              chip.active
                ? "inline-flex min-h-10 items-center bg-black px-4 py-2 text-[11px] font-semibold tracking-[0.15em] text-white uppercase"
                : "inline-flex min-h-10 items-center border border-charcoal/25 bg-white px-4 py-2 text-[11px] font-semibold tracking-[0.15em] text-charcoal uppercase transition-colors duration-200 hover:border-black hover:text-black"
            }
          >
            {chip.label}
          </Link>
        ))}
      </nav>

      {/* Mobile: the filter bar folds away behind one tap (owner
          request, 2026-12-03) so products start on the first screen
          instead of below a full screen of form fields. Same GET
          form, second copy with its own field ids. */}
      <details
        open={hasFilters || undefined}
        className="mt-4 border border-charcoal/15 bg-white sm:hidden"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-semibold tracking-[0.18em] text-black uppercase [&::-webkit-details-marker]:hidden">
          <span>Filters{hasFilters ? " (on)" : ""}</span>
          <span aria-hidden="true" className="text-base leading-none">
            +
          </span>
        </summary>
        <form
          method="get"
          action="/shop"
          className="border-t border-charcoal/15 p-4"
        >
          {filters.category ? (
            <input type="hidden" name="category" value={filters.category} />
          ) : null}
          <div className="grid grid-cols-2 gap-4">
            <FilterFields p="mfilter" filters={filters} categories={categories} facets={facets} minRaw={first(params.min)} maxRaw={first(params.max)} topBar />
          </div>
        </form>
      </details>

      <form
        method="get"
        action="/shop"
        aria-label="Filter products"
        className="mt-4 hidden border border-charcoal/15 bg-white p-4 sm:block sm:p-5"
      >
        {filters.category ? (
          <input type="hidden" name="category" value={filters.category} />
        ) : null}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          <FilterFields p="filter" filters={filters} categories={categories} facets={facets} minRaw={first(params.min)} maxRaw={first(params.max)} topBar />
        </div>
      </form>

      <div className="mt-6 sm:mt-8">
      {products.length === 0 ? (
        <p className="border border-charcoal/15 bg-white px-4 py-8 text-center text-sm text-charcoal">
          No products match those filters yet.{" "}
          <Link href="/shop" className="font-semibold text-black transition-opacity duration-200 hover:opacity-70">
            Browse everything
          </Link>
          .
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-4 sm:gap-y-10 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((product) => (
            <li key={product.id}>
              <ProductCard
                product={product}
                rating={cardRatings.get(product.id) ?? null}
              />
            </li>
          ))}
        </ul>
      )}
      </div>
</div>
  );
}
