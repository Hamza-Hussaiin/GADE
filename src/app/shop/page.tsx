import type { Metadata } from "next";
import Link from "next/link";
import * as catalog from "@/server/services/catalog";
import type { ProductFilters, ProductSort } from "@/server/services/catalog";
import { parseRupeesToPaisa } from "@/lib/money";
import { inputClass, labelClass, secondaryButtonClass } from "@/components/forms";
import ProductCard from "@/components/storefront/ProductCard";

export const metadata: Metadata = {
  title: "Shop",
  description: "Shop GADE — minimalist clothing and accessories. MORE FOR LESS.",
};

export const dynamic = "force-dynamic";

const SORTS: Array<{ value: ProductSort; label: string }> = [
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
];

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

interface FilterFieldsProps {
  p: string;
  filters: ProductFilters;
  categories: Awaited<ReturnType<typeof catalog.listCategories>>;
  facets: ReturnType<typeof catalog.productFacets>;
  minRaw: string;
  maxRaw: string;
}

function FilterFields({ p, filters, categories, facets, minRaw, maxRaw }: FilterFieldsProps) {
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
              <div className="flex flex-wrap items-end gap-4">
                <label className="flex items-center gap-2 text-sm text-charcoal">
                  <input
                    type="checkbox"
                    name="availability"
                    value="in-stock"
                    defaultChecked={filters.inStockOnly}
                  />
                  In stock only
                </label>
                <button type="submit" className={secondaryButtonClass}>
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

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-black sm:text-3xl">
        Shop
      </h1>
      <p className="mt-1 text-sm text-medium-grey">
        {products.length} {products.length === 1 ? "product" : "products"}
        {hasFilters ? (
          <>
            {" · "}
            <Link href="/shop" className="underline underline-offset-4">
              Clear filters
            </Link>
          </>
        ) : null}
      </p>

      {/* Desktop: full filter bar. Mobile: collapsed behind a toggle so
          the products start near the top instead of after a long form. */}
      <form
        method="get"
        action="/shop"
        className="mt-6 hidden gap-3 border border-charcoal/20 bg-white p-4 sm:grid sm:grid-cols-3 lg:grid-cols-4"
        aria-label="Filter products"
      >
        <FilterFields p="filter" filters={filters} categories={categories} facets={facets} minRaw={first(params.min)} maxRaw={first(params.max)} />
      </form>
      <details className="group mt-6 border border-charcoal/20 bg-white sm:hidden">
        <summary className="flex cursor-pointer items-center justify-between px-4 py-3 text-sm font-medium text-black">
          Filters &amp; sort
          <span aria-hidden="true" className="text-medium-grey transition-transform duration-200 group-open:rotate-180">
            ▾
          </span>
        </summary>
        <form method="get" action="/shop" className="grid gap-3 border-t border-charcoal/20 p-4" aria-label="Filter products">
          <FilterFields p="mfilter" filters={filters} categories={categories} facets={facets} minRaw={first(params.min)} maxRaw={first(params.max)} />
        </form>
      </details>

      {products.length === 0 ? (
        <p className="mt-10 border border-charcoal/20 bg-white px-4 py-8 text-center text-sm text-charcoal">
          No products match those filters yet.{" "}
          <Link href="/shop" className="underline underline-offset-4">
            Browse everything
          </Link>
          .
        </p>
      ) : (
        <ul className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {products.map((product) => (
            <li key={product.id}>
              <ProductCard product={product} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
