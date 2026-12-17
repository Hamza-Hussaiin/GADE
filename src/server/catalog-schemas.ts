import { z } from "zod";
import { slugify } from "@/lib/slug";

/**
 * Catalog admin form validation (M2). Pure Zod schemas, shared by the
 * admin Server Actions and unit tests — the same pattern as
 * src/server/auth/validation.ts. Prices cross the form boundary in
 * RUPEES (what a human types) and are converted to integer paisa by
 * the actions via parseRupeesToPaisa before reaching the service.
 */

const nameSchema = z
  .string()
  .trim()
  .min(2, "Enter a name (at least 2 characters).")
  .max(120, "Name is too long.");

const slugSchema = z
  .string()
  .trim()
  .transform((value) => slugify(value))
  .refine(
    (value) => value.length >= 2,
    "Enter a slug (letters, numbers and dashes).",
  );

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "Text is too long.")
    .transform((value) => (value === "" ? null : value));

export const categorySchema = z.object({
  name: nameSchema,
  slug: slugSchema,
  parentId: z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value)),
  sortOrder: z.coerce
    .number("Sort order must be a number.")
    .int("Sort order must be a whole number.")
    .min(0, "Sort order cannot be negative.")
    .max(9999),
  isActive: z.boolean(),
});
export type CategoryInput = z.infer<typeof categorySchema>;

/**
 * The product's declared colours (owner request, 2026-12-03): typed
 * once in the Colours section of the product form, they drive the
 * per-colour picture groups, the variant colour picker and the
 * storefront colour selector. Duplicates (in any letter case) and
 * blanks are dropped, first spelling wins.
 */
const coloursSchema = z
  .array(z.string().trim().max(40, "A colour name is too long."))
  .max(24, "A product can have at most 24 colours.")
  .transform((values) => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const value of values) {
      if (value === "") continue;
      const key = value.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(value);
    }
    return result;
  })
  .default([]);

/**
 * The product discount percentage (owner request, 2026-12-18): typed
 * as a whole number from 0 to 90 in the product form. Blank means no
 * discount. Anything else, a negative, a fraction, over 90, or text,
 * is refused with one plain message; the database check constraint
 * mirrors the same range.
 */
const discountPercentSchema = z
  .string()
  .trim()
  .default("")
  .transform((value) => (value === "" ? "0" : value))
  .refine(
    (value) => /^\d+$/.test(value),
    "Discount percentage must be a whole number from 0 to 90.",
  )
  .transform((value) => Number(value))
  .refine(
    (value) => value <= 90,
    "Discount percentage must be a whole number from 0 to 90.",
  );

export const productSchema = z.object({
  name: nameSchema,
  slug: slugSchema,
  description: z
    .string()
    .trim()
    .min(10, "Enter a description (at least 10 characters).")
    .max(4000, "Description is too long."),
  fabric: optionalText(200),
  careNotes: optionalText(1000),
  sizeGuide: optionalText(1000),
  categoryId: z.string().trim().min(1, "Choose a category."),
  isActive: z.boolean(),
  colours: coloursSchema,
  discountPercent: discountPercentSchema,
});
export type ProductInput = z.infer<typeof productSchema>;

/** One variant row of the admin product form (price still in rupees). */
export const variantFormSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(1, "Enter a SKU.")
    .max(60, "SKU is too long.")
    .transform((value) => value.toUpperCase()),
  size: optionalText(40),
  colour: optionalText(40),
  /** Integer paisa, converted from the rupees field by the action. */
  pricePaisa: z
    .number("Enter a price.")
    .int("Price must be a whole number of paisa.")
    .positive("Price must be more than zero."),
  initialStock: z.coerce
    .number("Initial stock must be a number.")
    .int("Initial stock must be a whole number.")
    .min(0, "Initial stock cannot be negative.")
    .max(100000),
  isActive: z.boolean(),
});
export type VariantFormInput = z.infer<typeof variantFormSchema>;

/** Variant edit (no initial stock — stock moves via inventory only). */
export const variantEditSchema = variantFormSchema.omit({ initialStock: true });
export type VariantEditInput = z.infer<typeof variantEditSchema>;

export const stockAdjustSchema = z.object({
  variantId: z.string().trim().min(1, "Choose a variant."),
  delta: z.coerce
    .number("Enter a stock change.")
    .int("Stock change must be a whole number.")
    .refine((value) => value !== 0, "Stock change cannot be zero."),
  note: optionalText(300),
});
export type StockAdjustInput = z.infer<typeof stockAdjustSchema>;

/** Set a variant's stock to an exact level (stocktake form). The
 * target is parsed from the raw form string on purpose: a plain
 * z.coerce.number turns a cleared field ("") into 0, which would
 * silently empty the stock — a blank must be an error instead. */
export const stockSetSchema = z.object({
  variantId: z.string().trim().min(1, "Choose a variant."),
  target: z
    .string()
    .trim()
    .min(1, "Enter the stock level.")
    .regex(/^-?\d+$/, "Stock must be a whole number.")
    .transform((value) => Number(value))
    .pipe(
      z
        .number()
        .min(0, "Stock cannot be negative.")
        .max(100000, "Stock is too large."),
    ),
  note: optionalText(300),
});
export type StockSetInput = z.infer<typeof stockSetSchema>;
