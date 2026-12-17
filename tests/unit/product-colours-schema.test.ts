import { describe, expect, it } from "vitest";
import { productSchema } from "@/server/catalog-schemas";

/**
 * The product form's Colours list (owner request, 2026-12-03): the
 * schema is where typed colour names are cleaned before they become
 * the product's declared list — trimmed, blanks dropped, duplicates
 * (in any letter case) removed with the first spelling kept.
 */
const base = {
  name: "Test Product",
  slug: "test-product",
  description: "A product used by the colours schema tests.",
  fabric: "",
  careNotes: "",
  sizeGuide: "",
  categoryId: "cat-1",
  isActive: true,
};

describe("productSchema colours", () => {
  it("trims and drops blanks", () => {
    const parsed = productSchema.parse({
      ...base,
      colours: [" Black ", "", "White"],
    });
    expect(parsed.colours).toEqual(["Black", "White"]);
  });

  it("dedupes case-insensitively, keeping the first spelling", () => {
    const parsed = productSchema.parse({
      ...base,
      colours: ["Black", "black", "BLACK", "White"],
    });
    expect(parsed.colours).toEqual(["Black", "White"]);
  });

  it("defaults to an empty list when the form sends none", () => {
    const parsed = productSchema.parse({ ...base });
    expect(parsed.colours).toEqual([]);
  });
});

describe("variantFormSchema sku", () => {
  it("accepts a one-letter SKU made from a lone size", async () => {
    const { variantFormSchema } = await import("@/server/catalog-schemas");
    const parsed = variantFormSchema.parse({
      sku: "m",
      size: "M",
      colour: "",
      pricePaisa: 150_000,
      initialStock: 2,
      isActive: true,
    });
    expect(parsed.sku).toBe("M");
  });
});

describe("productSchema discount percentage", () => {
  it("accepts blank, 0 and whole percentages up to 90", () => {
    expect(productSchema.parse({ ...base }).discountPercent).toBe(0);
    expect(
      productSchema.parse({ ...base, discountPercent: "" }).discountPercent,
    ).toBe(0);
    expect(
      productSchema.parse({ ...base, discountPercent: "0" }).discountPercent,
    ).toBe(0);
    expect(
      productSchema.parse({ ...base, discountPercent: "7" }).discountPercent,
    ).toBe(7);
    expect(
      productSchema.parse({ ...base, discountPercent: " 90 " })
        .discountPercent,
    ).toBe(90);
  });

  it("refuses negative, over 90, fractional and non numeric values", () => {
    for (const discountPercent of ["-5", "91", "100", "7.5", "abc", "1e2"]) {
      const parsed = productSchema.safeParse({ ...base, discountPercent });
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(parsed.error.issues[0].message).toContain(
          "Discount percentage must be a whole number from 0 to 90.",
        );
      }
    }
  });
});
