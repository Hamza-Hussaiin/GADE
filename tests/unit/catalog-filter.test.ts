import { describe, expect, it } from "vitest";
import { filterProducts } from "@/server/services/catalog";
import type { CatalogProduct } from "@/server/services/catalog";

/**
 * Storefront filtering (M3, TRACK.md visitor flow step 3): the pure
 * function behind /shop — category, size, colour, fabric, price range
 * (integer paisa), availability, search (name + category) and the
 * three sorts.
 */

const clothing = { id: "c1", name: "Clothing", slug: "clothing" };
const accessories = { id: "c2", name: "Accessories", slug: "accessories" };

function product(
  overrides: Partial<CatalogProduct> & Pick<CatalogProduct, "name" | "slug">,
): CatalogProduct {
  return {
    id: `p-${overrides.slug}`,
    description: "A product.",
    fabric: null,
    careNotes: null,
    sizeGuide: null,
    sizeChartUrl: null,
    videoUrl: null,
    colours: [],
    discountPercent: 0,
    category: clothing,
    isActive: true,
    createdAt: "2026-11-20T09:00:00.000Z",
    updatedAt: "2026-11-20T09:00:00.000Z",
    variants: [],
    images: [],
    ...overrides,
  };
}

const tee = product({
  name: "Essential Tee",
  slug: "essential-tee",
  fabric: "Combed cotton jersey",
  createdAt: "2026-11-20T09:00:00.000Z",
  variants: [
    { id: "v1", sku: "TEE-S", size: "S", colour: "Black", pricePaisa: 200000, stock: 5, isActive: true },
    { id: "v2", sku: "TEE-M", size: "M", colour: "White", pricePaisa: 200000, stock: 0, isActive: true },
  ],
});

const shirt = product({
  name: "Oxford Shirt",
  slug: "oxford-shirt",
  fabric: "Cotton oxford weave",
  createdAt: "2026-11-25T09:00:00.000Z",
  variants: [
    { id: "v3", sku: "OXF-M", size: "M", colour: "White", pricePaisa: 400000, stock: 3, isActive: true },
  ],
});

const tote = product({
  name: "Canvas Tote",
  slug: "canvas-tote",
  category: accessories,
  fabric: "Heavy cotton canvas",
  createdAt: "2026-11-22T09:00:00.000Z",
  variants: [
    { id: "v4", sku: "TOTE", size: null, colour: "Black", pricePaisa: 150000, stock: 0, isActive: true },
  ],
});

const inactive = product({
  name: "Draft Hoodie",
  slug: "draft-hoodie",
  isActive: false,
  variants: [
    { id: "v5", sku: "HOD-M", size: "M", colour: "Black", pricePaisa: 500000, stock: 9, isActive: true },
  ],
});

const all = [tee, shirt, tote, inactive];
const slugs = (list: CatalogProduct[]) => list.map((p) => p.slug);

describe("filterProducts", () => {
  it("excludes inactive products by default", () => {
    expect(slugs(filterProducts(all, {}))).not.toContain("draft-hoodie");
  });

  it("filters by category slug", () => {
    expect(slugs(filterProducts(all, { category: "accessories" }))).toEqual([
      "canvas-tote",
    ]);
    expect(slugs(filterProducts(all, { category: "clothing" })).sort()).toEqual(
      ["essential-tee", "oxford-shirt"],
    );
  });

  it("filters by size and colour across variants", () => {
    expect(slugs(filterProducts(all, { size: "S" }))).toEqual(["essential-tee"]);
    expect(slugs(filterProducts(all, { size: "M" })).sort()).toEqual([
      "essential-tee",
      "oxford-shirt",
    ]);
    expect(slugs(filterProducts(all, { colour: "Black" })).sort()).toEqual([
      "canvas-tote",
      "essential-tee",
    ]);
  });

  it("filters by fabric substring, case-insensitive", () => {
    expect(slugs(filterProducts(all, { fabric: "cotton" })).sort()).toEqual([
      "canvas-tote",
      "essential-tee",
      "oxford-shirt",
    ]);
    expect(slugs(filterProducts(all, { fabric: "OXFORD" }))).toEqual([
      "oxford-shirt",
    ]);
  });

  it("filters by price range in paisa (lowest variant price)", () => {
    expect(
      slugs(filterProducts(all, { minPrice: 180000 })).sort(),
    ).toEqual(["essential-tee", "oxford-shirt"]);
    expect(slugs(filterProducts(all, { maxPrice: 200000 })).sort()).toEqual([
      "canvas-tote",
      "essential-tee",
    ]);
    expect(
      slugs(filterProducts(all, { minPrice: 160000, maxPrice: 300000 })),
    ).toEqual(["essential-tee"]);
  });

  it("filters to in-stock products only", () => {
    expect(slugs(filterProducts(all, { inStockOnly: true })).sort()).toEqual([
      "essential-tee",
      "oxford-shirt",
    ]);
  });

  it("searches product name and category name", () => {
    expect(slugs(filterProducts(all, { search: "oxford" }))).toEqual([
      "oxford-shirt",
    ]);
    expect(slugs(filterProducts(all, { search: "ACCESSORIES" }))).toEqual([
      "canvas-tote",
    ]);
    expect(slugs(filterProducts(all, { search: "clothing" })).sort()).toEqual([
      "essential-tee",
      "oxford-shirt",
    ]);
    expect(filterProducts(all, { search: "nonexistent" })).toEqual([]);
  });

  it("sorts newest first by default and explicitly", () => {
    expect(slugs(filterProducts(all, {}))).toEqual([
      "oxford-shirt",
      "canvas-tote",
      "essential-tee",
    ]);
    expect(slugs(filterProducts(all, { sort: "newest" }))).toEqual([
      "oxford-shirt",
      "canvas-tote",
      "essential-tee",
    ]);
  });

  it("sorts by price ascending and descending", () => {
    expect(slugs(filterProducts(all, { sort: "price-asc" }))).toEqual([
      "canvas-tote",
      "essential-tee",
      "oxford-shirt",
    ]);
    expect(slugs(filterProducts(all, { sort: "price-desc" }))).toEqual([
      "oxford-shirt",
      "essential-tee",
      "canvas-tote",
    ]);
  });

  it("filters and sorts by the discounted price customers pay", () => {
    const discounted = product({
      name: "Sale Hoodie",
      slug: "sale-hoodie",
      discountPercent: 50,
      variants: [
        { id: "v6", sku: "SAL-M", size: "M", colour: "Black", pricePaisa: 300000, stock: 4, isActive: true },
      ],
    });
    const withSale = [...all, discounted];
    // Original PKR 3,000, pays PKR 1,500: inside a 1,600 cap and
    // cheapest in price order despite the higher list price.
    expect(slugs(filterProducts(withSale, { maxPrice: 160000 })).sort()).toEqual([
      "canvas-tote",
      "sale-hoodie",
    ]);
    expect(slugs(filterProducts(withSale, { sort: "price-asc" }))[0]).toBe(
      "canvas-tote",
    );
    expect(
      slugs(filterProducts(withSale, { sort: "price-asc" })).indexOf(
        "sale-hoodie",
      ),
    ).toBeLessThan(
      slugs(filterProducts(withSale, { sort: "price-asc" })).indexOf(
        "essential-tee",
      ),
    );
  });

  it("combines filters", () => {
    expect(
      slugs(
        filterProducts(all, {
          category: "clothing",
          colour: "White",
          inStockOnly: true,
          maxPrice: 300000,
        }),
      ),
    ).toEqual(["essential-tee"]);
  });
});
