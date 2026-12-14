/**
 * Catalog view types (M2/M3). Services hand these plain shapes to
 * pages — never raw Prisma rows — so the storefront's pure filter
 * function, the built-in sample catalog and the database wrapper all
 * speak the same language. Dates are ISO strings to stay serialisable
 * across the server/client boundary.
 */

export interface CatalogCategory {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  sortOrder: number;
  isActive: boolean;
  /** ISO 8601 — drives sitemap lastmod. */
  updatedAt: string;
}

export interface CatalogVariant {
  id: string;
  sku: string;
  size: string | null;
  colour: string | null;
  /** Integer paisa — never rupees, never a float. */
  pricePaisa: number;
  stock: number;
  isActive: boolean;
}

export interface CatalogImage {
  id: string;
  url: string;
  alt: string;
  sortOrder: number;
  /** Colour this picture belongs to, or null when it suits every colour. */
  colour: string | null;
}

export interface CatalogProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  fabric: string | null;
  careNotes: string | null;
  sizeGuide: string | null;
  sizeChartUrl: string | null;
  videoUrl: string | null;
  /** The product's declared colours, in the admin's order. The
   * storefront colour selector reads this list first and adds any
   * variant colours that are not on it, so nothing sellable hides. */
  colours: string[];
  category: { id: string; name: string; slug: string };
  isActive: boolean;
  /** ISO 8601 — drives the "newest" sort. */
  createdAt: string;
  /** ISO 8601 — drives sitemap lastmod. */
  updatedAt: string;
  variants: CatalogVariant[];
  images: CatalogImage[];
}

export interface CatalogReview {
  id: string;
  rating: number;
  body: string;
  photoUrl: string | null;
  /** All review photos (photoUrl is the legacy single photo). */
  photoUrls: string[];
  authorName: string | null;
  /** ISO 8601. */
  createdAt: string;
}

export type ProductSort = "newest" | "price-asc" | "price-desc";

/** Storefront browse filters (TRACK.md visitor flow step 3). */
export interface ProductFilters {
  /** Category slug. */
  category?: string;
  size?: string;
  colour?: string;
  fabric?: string;
  /** Integer paisa bounds on the product's lowest active-variant price. */
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  /** Matches product name and category name, case-insensitive. */
  search?: string;
  sort?: ProductSort;
}

/** A variant resolved for cart validation (server-side truth). */
export interface VariantDetail {
  variantId: string;
  sku: string;
  productName: string;
  productSlug: string;
  size: string | null;
  colour: string | null;
  pricePaisa: number;
  stock: number;
  imageUrl: string | null;
  /** False when the variant or its product is inactive or missing. */
  available: boolean;
}

/** The lowest price among a product's active variants, if any. Pure. */
export function productPricePaisa(product: CatalogProduct): number | null {
  const prices = product.variants
    .filter((variant) => variant.isActive)
    .map((variant) => variant.pricePaisa);
  return prices.length > 0 ? Math.min(...prices) : null;
}

/** Total stock across a product's active variants. Pure. */
export function productStock(product: CatalogProduct): number {
  return product.variants
    .filter((variant) => variant.isActive)
    .reduce((sum, variant) => sum + variant.stock, 0);
}
