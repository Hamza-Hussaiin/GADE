import type {
  CatalogCategory,
  CatalogProduct,
  CatalogReview,
} from "./catalog-types";

/**
 * Built-in sample catalog (M2/M3).
 *
 * Two jobs:
 *  1. No-database fallback: with no DATABASE_URL the storefront renders
 *     this catalog so the shop is visible and testable before a
 *     database is connected (same pattern as the brand defaults).
 *  2. Seed source: `prisma/seed.ts` upserts exactly this data, so the
 *     seeded store and the fallback store are identical.
 *
 * Prices are integer paisa. Ids are stable slugs/prefixed keys so the
 * seed can upsert idempotently and the fallback can resolve cart
 * variant ids.
 */

export const SAMPLE_CATEGORIES: CatalogCategory[] = [
  {
    id: "sample-category-clothing",
    name: "Clothing",
    slug: "clothing",
    parentId: null,
    sortOrder: 1,
    isActive: true,
    updatedAt: "2026-11-20T09:00:00.000Z",
  },
  {
    id: "sample-category-accessories",
    name: "Accessories",
    slug: "accessories",
    parentId: null,
    sortOrder: 2,
    isActive: true,
    updatedAt: "2026-11-20T09:00:00.000Z",
  },
];

const clothing = { id: "sample-category-clothing", name: "Clothing", slug: "clothing" };
const accessories = {
  id: "sample-category-accessories",
  name: "Accessories",
  slug: "accessories",
};

function variant(
  sku: string,
  size: string | null,
  colour: string | null,
  pricePaisa: number,
  stock: number,
) {
  return {
    id: `sample-variant-${sku.toLowerCase()}`,
    sku,
    size,
    colour,
    pricePaisa,
    stock,
    isActive: true,
  };
}

export const SAMPLE_PRODUCTS: CatalogProduct[] = [
  {
    id: "sample-product-essential-crew-neck-tee",
    name: "Essential Crew Neck Tee",
    slug: "essential-crew-neck-tee",
    description:
      "A heavyweight crew neck tee with a clean, boxy cut. Preshrunk and garment dyed for a soft hand feel that keeps its shape wash after wash.",
    fabric: "Combed cotton jersey, 220 GSM",
    careNotes: "Machine wash cold with like colours. Do not bleach. Line dry.",
    sizeChartUrl: null,
    videoUrl: null,
    colours: ["Black", "White", "Charcoal"],
    discountPercent: 0,
    sizeGuide:
      "S: chest 96 cm · M: chest 102 cm · L: chest 108 cm. Model wears M.",
    category: clothing,
    isActive: true,
    createdAt: "2026-11-20T09:00:00.000Z",
    updatedAt: "2026-11-20T09:00:00.000Z",
    variants: [
      variant("TEE-BLK-S", "S", "Black", 249900, 12),
      variant("TEE-BLK-M", "M", "Black", 249900, 8),
      variant("TEE-BLK-L", "L", "Black", 249900, 0),
      variant("TEE-WHT-S", "S", "White", 249900, 6),
      variant("TEE-WHT-M", "M", "White", 249900, 10),
      variant("TEE-WHT-L", "L", "White", 249900, 4),
      variant("TEE-CHA-M", "M", "Charcoal", 249900, 5),
    ],
    images: [
      {
        id: "sample-image-essential-crew-neck-tee",
        url: "/products/essential-crew-neck-tee.webp",
        alt: "Essential Crew Neck Tee in Black, front",
        sortOrder: 0,
        colour: "Black",
      },
      {
        id: "sample-image-essential-crew-neck-tee-back",
        url: "/products/essential-crew-neck-tee-back.webp",
        alt: "Essential Crew Neck Tee in Black, back",
        sortOrder: 1,
        colour: "Black",
      },
      {
        id: "sample-image-essential-crew-neck-tee-white",
        url: "/products/essential-crew-neck-tee-white.webp",
        alt: "Essential Crew Neck Tee in White, front",
        sortOrder: 2,
        colour: "White",
      },
      {
        id: "sample-image-essential-crew-neck-tee-charcoal",
        url: "/products/essential-crew-neck-tee-charcoal.webp",
        alt: "Essential Crew Neck Tee in Charcoal, front",
        sortOrder: 3,
        colour: "Charcoal",
      },
    ],
  },
  {
    id: "sample-product-slim-fit-oxford-shirt",
    name: "Slim Fit Oxford Shirt",
    slug: "slim-fit-oxford-shirt",
    description:
      "A button down oxford with a tailored slim fit, single chest pocket and matte buttons. Dresses up or down without trying.",
    fabric: "Cotton oxford weave",
    careNotes: "Machine wash warm. Iron on medium heat.",
    sizeChartUrl: null,
    videoUrl: null,
    colours: ["White", "Charcoal"],
    discountPercent: 0,
    sizeGuide: "M: chest 104 cm · L: chest 110 cm. Cut slim, so size up for a relaxed fit.",
    category: clothing,
    isActive: true,
    createdAt: "2026-11-24T09:00:00.000Z",
    updatedAt: "2026-11-24T09:00:00.000Z",
    variants: [
      variant("OXF-WHT-M", "M", "White", 399900, 7),
      variant("OXF-WHT-L", "L", "White", 399900, 9),
      variant("OXF-CHA-M", "M", "Charcoal", 399900, 3),
      variant("OXF-CHA-L", "L", "Charcoal", 399900, 6),
    ],
    images: [
      {
        id: "sample-image-slim-fit-oxford-shirt",
        url: "/products/slim-fit-oxford-shirt.webp",
        alt: "Slim Fit Oxford Shirt in White, front",
        sortOrder: 0,
        colour: "White",
      },
      {
        id: "sample-image-slim-fit-oxford-shirt-back",
        url: "/products/slim-fit-oxford-shirt-back.webp",
        alt: "Slim Fit Oxford Shirt in White, back",
        sortOrder: 1,
        colour: "White",
      },
    ],
  },
  {
    id: "sample-product-ribbed-knit-sweater",
    name: "Ribbed Knit Sweater",
    slug: "ribbed-knit-sweater",
    description:
      "A dense ribbed knit with a crew neck and reinforced cuffs. Warm without bulk, in the two colours that go with everything.",
    fabric: "Wool blend knit",
    careNotes: "Hand wash cold or dry clean. Dry flat.",
    sizeChartUrl: null,
    videoUrl: null,
    colours: ["Charcoal", "Black"],
    discountPercent: 0,
    sizeGuide: "S: chest 98 cm · M: chest 104 cm · L: chest 110 cm.",
    category: clothing,
    isActive: true,
    createdAt: "2026-11-26T09:00:00.000Z",
    updatedAt: "2026-11-26T09:00:00.000Z",
    variants: [
      variant("SWT-CHA-S", "S", "Charcoal", 549900, 3),
      variant("SWT-CHA-M", "M", "Charcoal", 549900, 2),
      variant("SWT-BLK-M", "M", "Black", 549900, 4),
      variant("SWT-BLK-L", "L", "Black", 549900, 0),
    ],
    images: [
      {
        id: "sample-image-ribbed-knit-sweater",
        url: "/products/ribbed-knit-sweater.webp",
        alt: "Ribbed Knit Sweater in Charcoal, front",
        sortOrder: 0,
        colour: "Charcoal",
      },
      {
        id: "sample-image-ribbed-knit-sweater-black",
        url: "/products/ribbed-knit-sweater-black.webp",
        alt: "Ribbed Knit Sweater in Black, front",
        sortOrder: 1,
        colour: "Black",
      },
    ],
  },
  {
    id: "sample-product-canvas-tote-bag",
    name: "Canvas Tote Bag",
    slug: "canvas-tote-bag",
    description:
      "A heavy duty everyday tote with reinforced handles and an inside pocket. Fits a 14 inch laptop, a change of clothes, and then some.",
    fabric: "Heavy cotton canvas, 16 oz",
    careNotes: "Spot clean with a damp cloth. Do not machine wash.",
    sizeChartUrl: null,
    videoUrl: null,
    colours: ["Black", "White"],
    discountPercent: 0,
    sizeGuide: "One size: 38 cm wide × 40 cm tall, 55 cm handles.",
    category: accessories,
    isActive: true,
    createdAt: "2026-11-22T09:00:00.000Z",
    updatedAt: "2026-11-22T09:00:00.000Z",
    variants: [
      variant("TOTE-BLK", null, "Black", 149900, 15),
      variant("TOTE-WHT", null, "White", 149900, 11),
    ],
    images: [
      {
        id: "sample-image-canvas-tote-bag",
        url: "/products/canvas-tote-bag.webp",
        alt: "Canvas Tote Bag in Black, front",
        sortOrder: 0,
        colour: "Black",
      },
    ],
  },
];

/** Approved sample reviews, keyed by product slug. */
export const SAMPLE_REVIEWS: Readonly<Record<string, CatalogReview[]>> = {
  "essential-crew-neck-tee": [
    {
      id: "sample-review-tee-1",
      rating: 5,
      body: "Heavy, clean and exactly the fit shown. The black has not faded after several washes.",
      photoUrl: null,
      photoUrls: [],
      authorName: "Ahmed R.",
      createdAt: "2026-11-25T12:30:00.000Z",
    },
    {
      id: "sample-review-tee-2",
      rating: 4,
      body: "Great quality for the price. Sizing runs slightly relaxed, which I prefer.",
      photoUrl: null,
      photoUrls: [],
      authorName: "Fatima K.",
      createdAt: "2026-11-26T15:45:00.000Z",
    },
  ],
  "canvas-tote-bag": [
    {
      id: "sample-review-tote-1",
      rating: 5,
      body: "Carries my laptop and gym clothes daily. Handles feel unbreakable.",
      photoUrl: null,
      photoUrls: [],
      authorName: "Usman T.",
      createdAt: "2026-11-27T10:15:00.000Z",
    },
  ],
};
