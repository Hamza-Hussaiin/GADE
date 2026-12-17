import { randomBytes } from "node:crypto";
import {
  cloudinaryCloudName,
  isOwnCloudinaryUrl,
  savePublicFile,
  savePublicVideoFile,
} from "@/server/storage";
import type {
  Category,
  Product,
  ProductImage,
  ProductVariant,
} from "@prisma/client";
import { getDb } from "@/server/db";
import { effectivePricePaisa } from "@/lib/money";
import { logAudit } from "@/server/auth/audit";
import { AuthError } from "@/server/auth/permissions";
import type {
  CategoryInput,
  ProductInput,
  VariantEditInput,
  VariantFormInput,
} from "@/server/catalog-schemas";
import { adjustStock } from "./inventory";
import {
  SAMPLE_CATEGORIES,
  SAMPLE_PRODUCTS,
  SAMPLE_REVIEWS,
} from "./sample-catalog";
import {
  productPricePaisa,
  type CatalogCategory,
  type CatalogProduct,
  type CatalogReview,
  type ProductFilters,
  type VariantDetail,
} from "./catalog-types";

export * from "./catalog-types";

/**
 * Catalog service (M2 admin + M3 storefront).
 *
 * Read paths follow the brand-service pattern: with no database — or
 * on any read failure — they serve the built-in SAMPLE_CATALOG so the
 * storefront always renders. Write paths require a database and are
 * audit-logged; the calling Server Actions guard them with
 * `requirePermission(...)`.
 *
 * Filtering/sorting/search is a PURE function over product arrays
 * (`filterProducts`), so it is unit-tested directly and shared by the
 * database wrapper and the sample fallback.
 */

/* ------------------------------------------------------------------ */
/* Pure storefront filtering (TRACK.md visitor flow step 3).           */
/* ------------------------------------------------------------------ */

export function filterProducts(
  products: readonly CatalogProduct[],
  filters: ProductFilters,
): CatalogProduct[] {
  const search = filters.search?.trim().toLowerCase();
  const result = products.filter((product) => {
    if (!product.isActive) return false;
    if (filters.category && product.category.slug !== filters.category) {
      return false;
    }
    const activeVariants = product.variants.filter((v) => v.isActive);
    if (filters.size) {
      if (!activeVariants.some((v) => v.size === filters.size)) return false;
    }
    if (filters.colour) {
      if (!activeVariants.some((v) => v.colour === filters.colour)) {
        return false;
      }
    }
    if (filters.fabric) {
      if (
        !product.fabric
          ?.toLowerCase()
          .includes(filters.fabric.trim().toLowerCase())
      ) {
        return false;
      }
    }
    const price = productPricePaisa(product);
    if (filters.minPrice !== undefined) {
      if (price === null || price < filters.minPrice) return false;
    }
    if (filters.maxPrice !== undefined) {
      if (price === null || price > filters.maxPrice) return false;
    }
    if (filters.inStockOnly) {
      if (!activeVariants.some((v) => v.stock > 0)) return false;
    }
    if (search) {
      const inName = product.name.toLowerCase().includes(search);
      const inCategory = product.category.name.toLowerCase().includes(search);
      if (!inName && !inCategory) return false;
    }
    return true;
  });

  const sort = filters.sort ?? "newest";
  const sorted = [...result];
  if (sort === "newest") {
    sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } else {
    const direction = sort === "price-asc" ? 1 : -1;
    sorted.sort((a, b) => {
      const priceA = productPricePaisa(a) ?? Number.MAX_SAFE_INTEGER;
      const priceB = productPricePaisa(b) ?? Number.MAX_SAFE_INTEGER;
      if (priceA !== priceB) return (priceA - priceB) * direction;
      return a.name.localeCompare(b.name);
    });
  }
  return sorted;
}

/** Distinct filter facets (sizes, colours, fabrics) across products. Pure. */
export function productFacets(products: readonly CatalogProduct[]): {
  sizes: string[];
  colours: string[];
  fabrics: string[];
} {
  const sizes = new Set<string>();
  const colours = new Set<string>();
  const fabrics = new Set<string>();
  for (const product of products) {
    if (product.fabric) fabrics.add(product.fabric);
    for (const variant of product.variants) {
      if (!variant.isActive) continue;
      if (variant.size) sizes.add(variant.size);
      if (variant.colour) colours.add(variant.colour);
    }
  }
  return {
    sizes: [...sizes].sort(),
    colours: [...colours].sort(),
    fabrics: [...fabrics].sort(),
  };
}

/* ------------------------------------------------------------------ */
/* Row mapping (Prisma -> view types).                                 */
/* ------------------------------------------------------------------ */

type ProductRow = Product & {
  category: { id: string; name: string; slug: string };
  variants: ProductVariant[];
  images: ProductImage[];
};

function mapCategory(row: Category): CatalogCategory {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    parentId: row.parentId,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapProduct(row: ProductRow): CatalogProduct {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    fabric: row.fabric,
    careNotes: row.careNotes,
    sizeGuide: row.sizeGuide,
    sizeChartUrl: row.sizeChartUrl,
    videoUrl: row.videoUrl,
    colours: row.colours ?? [],
    discountPercent: row.discountPercent ?? 0,
    category: {
      id: row.category.id,
      name: row.category.name,
      slug: row.category.slug,
    },
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    variants: row.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      size: variant.size,
      colour: variant.colour,
      pricePaisa: variant.pricePaisa,
      stock: variant.stock,
      isActive: variant.isActive,
    })),
    images: [...row.images]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((image) => ({
        id: image.id,
        url: image.url,
        alt: image.alt,
        sortOrder: image.sortOrder,
        colour: image.colour,
      })),
  };
}

const productInclude = {
  category: { select: { id: true, name: true, slug: true } },
  variants: { orderBy: { sku: "asc" } },
  images: { orderBy: { sortOrder: "asc" } },
} as const;

/* ------------------------------------------------------------------ */
/* Storefront reads (no-DB fallback: the sample catalog).              */
/* ------------------------------------------------------------------ */

export async function listCategories(
  activeOnly = true,
): Promise<CatalogCategory[]> {
  const db = getDb();
  if (!db) {
    return SAMPLE_CATEGORIES.filter((c) => !activeOnly || c.isActive);
  }
  try {
    const rows = await db.category.findMany({
      where: activeOnly ? { isActive: true } : undefined,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
    return rows.map(mapCategory);
  } catch {
    return SAMPLE_CATEGORIES.filter((c) => !activeOnly || c.isActive);
  }
}

async function allProducts(): Promise<CatalogProduct[]> {
  const db = getDb();
  if (!db) {
    return SAMPLE_PRODUCTS;
  }
  try {
    const rows = await db.product.findMany({ include: productInclude });
    return rows.map(mapProduct);
  } catch {
    return SAMPLE_PRODUCTS;
  }
}

/** Browse the storefront: active products, filtered and sorted. */
export async function listProducts(
  filters: ProductFilters = {},
): Promise<CatalogProduct[]> {
  return filterProducts(await allProducts(), filters);
}

/** Unfiltered active products (filter facets, home page). */
export async function listAllActiveProducts(): Promise<CatalogProduct[]> {
  return (await allProducts()).filter((product) => product.isActive);
}

export async function getProductBySlug(
  slug: string,
): Promise<CatalogProduct | null> {
  const products = await allProducts();
  return products.find((p) => p.slug === slug && p.isActive) ?? null;
}

/** Same-category products, excluding the product itself (max 4). */
export async function relatedProducts(
  product: CatalogProduct,
  limit = 4,
): Promise<CatalogProduct[]> {
  const products = await allProducts();
  return products
    .filter(
      (p) =>
        p.isActive &&
        p.id !== product.id &&
        p.category.slug === product.category.slug,
    )
    .slice(0, limit);
}

/** Latest approved reviews for a product, newest first, capped for display. */
export const PRODUCT_PAGE_REVIEW_LIMIT = 50;

export async function getApprovedReviews(
  productId: string,
  limit: number = PRODUCT_PAGE_REVIEW_LIMIT,
): Promise<CatalogReview[]> {
  const db = getDb();
  if (!db) {
    const product = SAMPLE_PRODUCTS.find((p) => p.id === productId);
    return product ? (SAMPLE_REVIEWS[product.slug] ?? []) : [];
  }
  try {
    const rows = await db.review.findMany({
      where: { productId, status: "approved" },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: { user: { select: { name: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      rating: row.rating,
      body: row.body,
      photoUrl: row.photoUrl,
      photoUrls:
        row.photoUrls.length > 0
          ? row.photoUrls
          : row.photoUrl
            ? [row.photoUrl]
            : [],
      authorName: row.user?.name ?? null,
      createdAt: row.createdAt.toISOString(),
    }));
  } catch {
    const product = SAMPLE_PRODUCTS.find((p) => p.id === productId);
    return product ? (SAMPLE_REVIEWS[product.slug] ?? []) : [];
  }
}

/**
 * Resolve cart variant ids to current server-side price/stock truth.
 * Missing or inactive variants come back `available: false` — the
 * browser's cart is never trusted (TRACK.md flow step 5).
 */
export async function getVariantDetails(
  variantIds: readonly string[],
): Promise<VariantDetail[]> {
  const missing = (variantId: string): VariantDetail => ({
    variantId,
    sku: "",
    productName: "No longer available",
    productSlug: "",
    size: null,
    colour: null,
    pricePaisa: 0,
    originalPricePaisa: 0,
    discountPercent: 0,
    stock: 0,
    imageUrl: null,
    available: false,
  });
  const db = getDb();
  if (!db) {
    // No-database preview mode: resolve from the sample catalog.
    const byId = new Map<string, VariantDetail>();
    for (const product of SAMPLE_PRODUCTS) {
      for (const variant of product.variants) {
        byId.set(variant.id, {
          variantId: variant.id,
          sku: variant.sku,
          productName: product.name,
          productSlug: product.slug,
          size: variant.size,
          colour: variant.colour,
          pricePaisa: effectivePricePaisa(
            variant.pricePaisa,
            product.discountPercent,
          ),
          originalPricePaisa: variant.pricePaisa,
          discountPercent: product.discountPercent,
          stock: variant.stock,
          imageUrl: product.images[0]?.url ?? null,
          available: product.isActive && variant.isActive,
        });
      }
    }
    return variantIds.map((variantId) => byId.get(variantId) ?? missing(variantId));
  }
  // Audit MIN-06: with a database, fetch ONLY the requested variants
  // (the old code loaded the entire catalogue into memory on every
  // cart/checkout call) and never substitute sample products for real
  // ones — a database failure now surfaces instead of silently
  // pricing a checkout from demo data.
  const rows = await db.productVariant.findMany({
    where: { id: { in: [...variantIds] } },
    include: {
      product: {
        select: {
          name: true,
          slug: true,
          isActive: true,
          discountPercent: true,
          images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
        },
      },
    },
  });
  const byId = new Map(
    rows.map((variant) => [
      variant.id,
      {
        variantId: variant.id,
        sku: variant.sku,
        productName: variant.product.name,
        productSlug: variant.product.slug,
        size: variant.size,
        colour: variant.colour,
        // The charged price: variant price after the product
        // discount. Cart, checkout and order snapshots read this
        // field, so the discounted amount is what is charged.
        pricePaisa: effectivePricePaisa(
          variant.pricePaisa,
          variant.product.discountPercent,
        ),
        originalPricePaisa: variant.pricePaisa,
        discountPercent: variant.product.discountPercent,
        stock: variant.stock,
        imageUrl: variant.product.images[0]?.url ?? null,
        available: variant.product.isActive && variant.isActive,
      } satisfies VariantDetail,
    ]),
  );
  return variantIds.map((variantId) => byId.get(variantId) ?? missing(variantId));
}

/* ------------------------------------------------------------------ */
/* Admin writes (require a database; audit-logged).                    */
/* ------------------------------------------------------------------ */

function requireDb() {
  const db = getDb();
  if (!db) {
    throw new AuthError(
      "UNAVAILABLE",
      "Catalog changes are unavailable until a database is connected.",
    );
  }
  return db;
}

export async function createCategory(
  actorId: string,
  input: CategoryInput,
): Promise<CatalogCategory> {
  const db = requireDb();
  const row = await db.category.create({
    data: {
      name: input.name,
      slug: input.slug,
      parentId: input.parentId,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    },
  });
  await logAudit({
    actorId,
    action: "category.create",
    entity: "category",
    entityId: row.id,
    newValue: { name: row.name, slug: row.slug, parentId: row.parentId },
  });
  return mapCategory(row);
}

export async function updateCategory(
  actorId: string,
  id: string,
  input: CategoryInput,
): Promise<CatalogCategory> {
  const db = requireDb();
  const before = await db.category.findUnique({ where: { id } });
  if (!before) {
    throw new AuthError("VALIDATION", "Category not found.");
  }
  if (input.parentId === id) {
    throw new AuthError("VALIDATION", "A category cannot be its own parent.");
  }
  const row = await db.category.update({
    where: { id },
    data: {
      name: input.name,
      slug: input.slug,
      parentId: input.parentId,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    },
  });
  await logAudit({
    actorId,
    action: "category.update",
    entity: "category",
    entityId: id,
    oldValue: {
      name: before.name,
      slug: before.slug,
      parentId: before.parentId,
      isActive: before.isActive,
    },
    newValue: {
      name: row.name,
      slug: row.slug,
      parentId: row.parentId,
      isActive: row.isActive,
    },
  });
  return mapCategory(row);
}

export async function setCategoryActive(
  actorId: string,
  id: string,
  isActive: boolean,
): Promise<void> {
  const db = requireDb();
  const before = await db.category.findUnique({ where: { id } });
  if (!before) {
    throw new AuthError("VALIDATION", "Category not found.");
  }
  await db.category.update({ where: { id }, data: { isActive } });
  await logAudit({
    actorId,
    action: isActive ? "category.activate" : "category.deactivate",
    entity: "category",
    entityId: id,
    oldValue: { isActive: before.isActive },
    newValue: { isActive },
  });
}

/** Admin product list rows (includes inactive products). */
export interface AdminProductRow {
  id: string;
  name: string;
  slug: string;
  categoryName: string;
  variantCount: number;
  discountPercent: number;
  totalStock: number;
  isActive: boolean;
  imageUrl: string | null;
}

export async function listProductsAdmin(): Promise<AdminProductRow[]> {
  const db = getDb();
  if (!db) {
    return SAMPLE_PRODUCTS.map((product) => ({
      id: product.id,
      name: product.name,
      slug: product.slug,
      categoryName: product.category.name,
      variantCount: product.variants.length,
      discountPercent: product.discountPercent,
      totalStock: product.variants.reduce((sum, v) => sum + v.stock, 0),
      isActive: product.isActive,
      imageUrl: product.images[0]?.url ?? null,
    }));
  }
  try {
    const rows = await db.product.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        category: { select: { name: true } },
        variants: { select: { stock: true } },
        images: { orderBy: { sortOrder: "asc" }, take: 1 },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      categoryName: row.category.name,
      variantCount: row.variants.length,
      discountPercent: row.discountPercent,
      totalStock: row.variants.reduce((sum, v) => sum + v.stock, 0),
      isActive: row.isActive,
      imageUrl: row.images[0]?.url ?? null,
    }));
  } catch {
    return [];
  }
}

/** One product for the admin edit page (inactive included). */
export async function getProductAdmin(
  id: string,
): Promise<CatalogProduct | null> {
  const db = getDb();
  if (!db) {
    return SAMPLE_PRODUCTS.find((p) => p.id === id) ?? null;
  }
  try {
    const row = await db.product.findUnique({
      where: { id },
      include: productInclude,
    });
    return row ? mapProduct(row) : null;
  } catch {
    return null;
  }
}

/**
 * Create a product with its variants. Each variant's initial stock is
 * set through the inventory service (reason "initial") — never by
 * writing `stock` directly — so the ledger is complete from day one.
 */
export async function createProduct(
  actorId: string,
  input: ProductInput,
  variants: VariantFormInput[],
): Promise<CatalogProduct> {
  const db = requireDb();
  const row = await db.product.create({
    data: {
      name: input.name,
      slug: input.slug,
      description: input.description,
      fabric: input.fabric,
      careNotes: input.careNotes,
      sizeGuide: input.sizeGuide,
      colours: input.colours,
      discountPercent: input.discountPercent,
      categoryId: input.categoryId,
      isActive: input.isActive,
      variants: {
        create: variants.map((variant) => ({
          sku: variant.sku,
          size: variant.size,
          colour: variant.colour,
          pricePaisa: variant.pricePaisa,
          isActive: variant.isActive,
        })),
      },
    },
    include: productInclude,
  });

  for (const created of row.variants) {
    const form = variants.find((v) => v.sku === created.sku);
    if (form && form.initialStock > 0) {
      await adjustStock(created.id, form.initialStock, "initial", actorId, "Initial stock");
    }
  }

  await logAudit({
    actorId,
    action: "product.create",
    entity: "product",
    entityId: row.id,
    newValue: {
      name: row.name,
      slug: row.slug,
      categoryId: row.categoryId,
      discountPercent: row.discountPercent,
      variants: row.variants.map((v) => v.sku),
    },
  });
  const created = await getProductAdmin(row.id);
  if (!created) {
    throw new AuthError("UNAVAILABLE", "Product was created but cannot be read back.");
  }
  return created;
}

export async function updateProduct(
  actorId: string,
  id: string,
  input: ProductInput,
): Promise<void> {
  const db = requireDb();
  const before = await db.product.findUnique({ where: { id } });
  if (!before) {
    throw new AuthError("VALIDATION", "Product not found.");
  }
  await db.product.update({
    where: { id },
    data: {
      name: input.name,
      slug: input.slug,
      description: input.description,
      fabric: input.fabric,
      careNotes: input.careNotes,
      sizeGuide: input.sizeGuide,
      colours: input.colours,
      discountPercent: input.discountPercent,
      categoryId: input.categoryId,
      isActive: input.isActive,
    },
  });
  await logAudit({
    actorId,
    action: "product.update",
    entity: "product",
    entityId: id,
    oldValue: {
      name: before.name,
      slug: before.slug,
      isActive: before.isActive,
      discountPercent: before.discountPercent,
    },
    newValue: {
      name: input.name,
      slug: input.slug,
      isActive: input.isActive,
      discountPercent: input.discountPercent,
    },
  });
}

export async function setProductActive(
  actorId: string,
  id: string,
  isActive: boolean,
): Promise<void> {
  const db = requireDb();
  const before = await db.product.findUnique({ where: { id } });
  if (!before) {
    throw new AuthError("VALIDATION", "Product not found.");
  }
  await db.product.update({ where: { id }, data: { isActive } });
  await logAudit({
    actorId,
    action: isActive ? "product.activate" : "product.deactivate",
    entity: "product",
    entityId: id,
    oldValue: { isActive: before.isActive },
    newValue: { isActive },
  });
}

export async function addVariant(
  actorId: string,
  productId: string,
  input: VariantFormInput,
): Promise<void> {
  const db = requireDb();
  const variant = await db.productVariant.create({
    data: {
      productId,
      sku: input.sku,
      size: input.size,
      colour: input.colour,
      pricePaisa: input.pricePaisa,
      isActive: input.isActive,
    },
  });
  if (input.initialStock > 0) {
    await adjustStock(variant.id, input.initialStock, "initial", actorId, "Initial stock");
  }
  await logAudit({
    actorId,
    action: "product.variant.create",
    entity: "product_variant",
    entityId: variant.id,
    newValue: { productId, sku: input.sku, pricePaisa: input.pricePaisa },
  });
}

export async function updateVariant(
  actorId: string,
  variantId: string,
  input: VariantEditInput,
): Promise<void> {
  const db = requireDb();
  const before = await db.productVariant.findUnique({ where: { id: variantId } });
  if (!before) {
    throw new AuthError("VALIDATION", "Variant not found.");
  }
  await db.productVariant.update({
    where: { id: variantId },
    data: {
      sku: input.sku,
      size: input.size,
      colour: input.colour,
      pricePaisa: input.pricePaisa,
      isActive: input.isActive,
    },
  });
  await logAudit({
    actorId,
    action: "product.variant.update",
    entity: "product_variant",
    entityId: variantId,
    oldValue: { sku: before.sku, pricePaisa: before.pricePaisa },
    newValue: { sku: input.sku, pricePaisa: input.pricePaisa },
  });
}

/**
 * Remove a variant completely (owner request, 2026-12-03): the
 * variant disappears from everywhere it is connected to. The schema
 * is built for exactly this — stock movements and stock
 * reservations cascade with the row, carts hold only variant ids
 * and re-resolve them on every view (so the line simply stops
 * appearing), and order items keep their purchase-time snapshots
 * with the variant link set to null, so past orders stay complete
 * and correct. The removal itself is audit-logged with a snapshot
 * of what was removed.
 */
export async function removeVariant(
  actorId: string,
  variantId: string,
): Promise<void> {
  const db = requireDb();
  const before = await db.productVariant.findUnique({
    where: { id: variantId },
  });
  if (!before) {
    throw new AuthError("VALIDATION", "Variant not found.");
  }
  await db.productVariant.delete({ where: { id: variantId } });
  await logAudit({
    actorId,
    action: "product.variant.remove",
    entity: "product_variant",
    entityId: variantId,
    oldValue: {
      productId: before.productId,
      sku: before.sku,
      size: before.size,
      colour: before.colour,
      pricePaisa: before.pricePaisa,
      stock: before.stock,
    },
  });
}

export interface ProductImageUpload {
  data: Uint8Array;
  mime: string;
  extension: string;
}

/**
 * Store a product image under `public/products/` with a unique
 * filename and record it — the same pattern as the brand logo upload
 * (src/server/services/brand.ts). Returns the public URL.
 */
export async function saveProductImage(
  actorId: string,
  productId: string,
  upload: ProductImageUpload,
  alt: string,
  colour: string | null = null,
): Promise<CatalogProduct["images"][number]> {
  const db = requireDb();
  const product = await db.product.findUnique({
    where: { id: productId },
    include: { variants: true },
  });
  if (!product) {
    throw new AuthError("VALIDATION", "Product not found.");
  }
  // Pictures are grouped by colour now (owner request, 2026-12-03):
  // up to 5 pictures per colour, plus 5 shared ones. A tagged picture
  // must belong to one of the product's colours (its declared list or
  // a variant colour), so a typo can never strand a picture where the
  // shop will never show it.
  const tagged = colour?.trim() || null;
  if (tagged) {
    const known = new Set<string>([
      ...(product.colours ?? []),
      ...product.variants
        .map((variant) => variant.colour)
        .filter((value): value is string => Boolean(value)),
    ]);
    if (!known.has(tagged)) {
      throw new AuthError(
        "VALIDATION",
        `"${tagged}" is not one of this product's colours. Add it in the Colours section first.`,
      );
    }
  }
  const groupCount = await db.productImage.count({
    where: { productId, colour: tagged },
  });
  if (groupCount >= 5) {
    throw new AuthError(
      "VALIDATION",
      tagged
        ? `The ${tagged} group already has 5 pictures. Delete one before adding another.`
        : "The shared pictures group already has 5 pictures. Delete one before adding another.",
    );
  }
  const total = await db.productImage.count({ where: { productId } });
  const unique = `${Date.now()}-${randomBytes(8).toString("hex")}`;
  const storageKey = `/products/${product.slug}-${unique}.${upload.extension}`;
  // Shared storage driver (audit MAJ-18): local disk in development,
  // Cloudinary when configured; the returned URL is what we store.
  const url = await savePublicFile(storageKey, upload.data);
  const image = await db.productImage.create({
    data: {
      productId,
      url,
      alt: alt || product.name,
      sortOrder: total,
      colour: tagged,
    },
  });
  await logAudit({
    actorId,
    action: "product.image.upload",
    entity: "product_image",
    entityId: image.id,
    newValue: { productId, url, colour: tagged },
  });
  return { id: image.id, url: image.url, alt: image.alt, sortOrder: image.sortOrder, colour: image.colour };
}

/**
 * Tag a picture with a colour (quick add slice): the shop card swaps
 * to the pictures of the colour the shopper selects. An empty value
 * clears the tag (picture becomes generic to every colour). The
 * colour must be one of the product's variant colours.
 */
export async function setProductImageColour(
  actorId: string,
  imageId: string,
  colour: string | null,
): Promise<void> {
  const db = requireDb();
  const image = await db.productImage.findUnique({
    where: { id: imageId },
    include: { product: { include: { variants: true } } },
  });
  if (!image) throw new AuthError("VALIDATION", "Image not found.");
  const trimmed = colour?.trim() || null;
  if (trimmed) {
    const known = new Set<string>([
      ...(image.product.colours ?? []),
      ...image.product.variants
        .map((variant) => variant.colour)
        .filter((value): value is string => Boolean(value)),
    ]);
    if (!known.has(trimmed)) {
      throw new AuthError(
        "VALIDATION",
        `"${trimmed}" is not one of this product's colours. Add it in the Colours section first.`,
      );
    }
  }
  await db.productImage.update({
    where: { id: imageId },
    data: { colour: trimmed },
  });
  await logAudit({
    actorId,
    action: "product.image.colour",
    entity: "product_image",
    entityId: imageId,
    oldValue: { colour: image.colour },
    newValue: { colour: trimmed },
  });
}

export async function deleteProductImage(
  actorId: string,
  imageId: string,
): Promise<void> {
  const db = requireDb();
  const image = await db.productImage.findUnique({ where: { id: imageId } });
  if (!image) {
    throw new AuthError("VALIDATION", "Image not found.");
  }
  await db.productImage.delete({ where: { id: imageId } });
  await logAudit({
    actorId,
    action: "product.image.delete",
    entity: "product_image",
    entityId: imageId,
    oldValue: { productId: image.productId, url: image.url },
  });
}


/**
 * Size chart picture (owner request, 2026-12-03): one chart image
 * per product, uploaded in the admin and shown on the product page
 * next to the text size guide. Stored exactly like a product photo.
 */
export async function saveProductSizeChart(
  actorId: string,
  productId: string,
  upload: ProductImageUpload,
): Promise<string> {
  const db = requireDb();
  const product = await db.product.findUnique({ where: { id: productId } });
  if (!product) {
    throw new AuthError("VALIDATION", "Product not found.");
  }
  const unique = `${Date.now()}-${randomBytes(8).toString("hex")}`;
  const storageKey = `/products/${product.slug}-size-chart-${unique}.${upload.extension}`;
  const url = await savePublicFile(storageKey, upload.data);
  await db.product.update({
    where: { id: productId },
    data: { sizeChartUrl: url },
  });
  await logAudit({
    actorId,
    action: "product.size_chart.upload",
    entity: "product",
    entityId: productId,
    newValue: { url },
  });
  return url;
}

export async function deleteProductSizeChart(
  actorId: string,
  productId: string,
): Promise<void> {
  const db = requireDb();
  const product = await db.product.findUnique({ where: { id: productId } });
  if (!product) {
    throw new AuthError("VALIDATION", "Product not found.");
  }
  await db.product.update({
    where: { id: productId },
    data: { sizeChartUrl: null },
  });
  await logAudit({
    actorId,
    action: "product.size_chart.delete",
    entity: "product",
    entityId: productId,
    oldValue: { url: product.sizeChartUrl },
  });
}

export interface ProductVideoUpload {
  data: Uint8Array;
  extension: string;
}

/**
 * Product video (owner request, 2026-12-03): one video per product,
 * shown in the storefront gallery with the photos. This entry point
 * takes the file bytes (local storage, or a server-side Cloudinary
 * upload); setProductVideoUrl below covers the direct
 * browser-to-Cloudinary path the live site uses.
 */
export async function saveProductVideo(
  actorId: string,
  productId: string,
  upload: ProductVideoUpload,
): Promise<string> {
  const db = requireDb();
  const product = await db.product.findUnique({ where: { id: productId } });
  if (!product) {
    throw new AuthError("VALIDATION", "Product not found.");
  }
  const unique = `${Date.now()}-${randomBytes(8).toString("hex")}`;
  const storageKey = `/products/${product.slug}-video-${unique}.${upload.extension}`;
  const url = await savePublicVideoFile(storageKey, upload.data);
  await db.product.update({
    where: { id: productId },
    data: { videoUrl: url },
  });
  await logAudit({
    actorId,
    action: "product.video.upload",
    entity: "product",
    entityId: productId,
    newValue: { url },
  });
  return url;
}

/**
 * Persist the URL of a video the browser uploaded directly to
 * Cloudinary. The URL is accepted only when it belongs to OUR
 * Cloudinary cloud — anything else is refused, so this action can
 * never be used to point a product at someone else's file.
 */
export async function setProductVideoUrl(
  actorId: string,
  productId: string,
  url: string,
): Promise<string> {
  const db = requireDb();
  const product = await db.product.findUnique({ where: { id: productId } });
  if (!product) {
    throw new AuthError("VALIDATION", "Product not found.");
  }
  const cloudName = cloudinaryCloudName();
  if (!cloudName || !isOwnCloudinaryUrl(url, cloudName)) {
    throw new AuthError(
      "VALIDATION",
      "That video address is not from this store's Cloudinary account.",
    );
  }
  await db.product.update({
    where: { id: productId },
    data: { videoUrl: url },
  });
  await logAudit({
    actorId,
    action: "product.video.upload",
    entity: "product",
    entityId: productId,
    newValue: { url },
  });
  return url;
}

export async function deleteProductVideo(
  actorId: string,
  productId: string,
): Promise<void> {
  const db = requireDb();
  const product = await db.product.findUnique({ where: { id: productId } });
  if (!product) {
    throw new AuthError("VALIDATION", "Product not found.");
  }
  await db.product.update({
    where: { id: productId },
    data: { videoUrl: null },
  });
  await logAudit({
    actorId,
    action: "product.video.delete",
    entity: "product",
    entityId: productId,
    oldValue: { url: product.videoUrl },
  });
}

/** Move an image one step earlier (-1) or later (+1) in the gallery. */
export async function moveProductImage(
  actorId: string,
  imageId: string,
  direction: -1 | 1,
): Promise<void> {
  const db = requireDb();
  const image = await db.productImage.findUnique({ where: { id: imageId } });
  if (!image) {
    throw new AuthError("VALIDATION", "Image not found.");
  }
  const siblings = await db.productImage.findMany({
    where: { productId: image.productId },
    orderBy: { sortOrder: "asc" },
  });
  const index = siblings.findIndex((s) => s.id === imageId);
  const swapWith = siblings[index + direction];
  if (!swapWith) {
    return;
  }
  await db.$transaction([
    db.productImage.update({
      where: { id: image.id },
      data: { sortOrder: swapWith.sortOrder },
    }),
    db.productImage.update({
      where: { id: swapWith.id },
      data: { sortOrder: image.sortOrder },
    }),
  ]);
  await logAudit({
    actorId,
    action: "product.image.reorder",
    entity: "product_image",
    entityId: imageId,
    newValue: { direction },
  });
}

/** All variants with product context, for the inventory admin table. */
export interface InventoryVariantRow {
  variantId: string;
  sku: string;
  size: string | null;
  colour: string | null;
  stock: number;
  isActive: boolean;
  productName: string;
}

export async function listInventoryVariants(): Promise<InventoryVariantRow[]> {
  const db = getDb();
  if (!db) {
    return SAMPLE_PRODUCTS.flatMap((product) =>
      product.variants.map((variant) => ({
        variantId: variant.id,
        sku: variant.sku,
        size: variant.size,
        colour: variant.colour,
        stock: variant.stock,
        isActive: variant.isActive,
        productName: product.name,
      })),
    );
  }
  try {
    const rows = await db.productVariant.findMany({
      orderBy: [{ product: { name: "asc" } }, { sku: "asc" }],
      include: { product: { select: { name: true } } },
    });
    return rows.map((row) => ({
      variantId: row.id,
      sku: row.sku,
      size: row.size,
      colour: row.colour,
      stock: row.stock,
      isActive: row.isActive,
      productName: row.product.name,
    }));
  } catch {
    return [];
  }
}
