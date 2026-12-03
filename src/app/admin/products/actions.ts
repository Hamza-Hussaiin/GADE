"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { User } from "@prisma/client";
import { getCurrentUser } from "@/server/auth/session";
import { AuthError, requirePermission } from "@/server/auth/permissions";
import { firstIssue } from "@/server/auth/validation";
import {
  productSchema,
  stockSetSchema,
  variantEditSchema,
  variantFormSchema,
  type VariantFormInput,
} from "@/server/catalog-schemas";
import { parseRupeesToPaisa } from "@/lib/money";
import { prepareImage } from "@/server/image-data";
import * as catalog from "@/server/services/catalog";
import { setStock } from "@/server/services/inventory";

/**
 * Product admin Server Actions (M2). Every action re-checks
 * `catalog.manage` server-side; mutations are audit-logged inside the
 * catalog service, and variant stock only ever moves through the
 * inventory service. Prices cross the form in rupees and are converted
 * to integer paisa here — the service never sees rupees.
 */

function backTo(
  path: string,
  message: { notice?: string; error?: string },
): never {
  const params = new URLSearchParams();
  if (message.notice) params.set("notice", message.notice);
  if (message.error) params.set("error", message.error);
  const query = params.toString();
  redirect(query ? `${path}?${query}` : path);
}

async function requireCatalogManager(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  try {
    return requirePermission(user, "catalog.manage");
  } catch (error) {
    if (error instanceof AuthError) {
      backTo("/admin/products", {
        error: "You do not have permission to manage the catalog.",
      });
    }
    throw error;
  }
}

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Translate a Prisma unique-constraint failure (P2002) into a plain
 * message the owner can act on. Before this, reusing a SKU or slug —
 * an easy, natural mistake — threw an unhandled error and landed on
 * the generic error page, losing the whole form.
 */
function uniqueViolationMessage(error: unknown): string | null {
  if (
    typeof error !== "object" ||
    error === null ||
    (error as { code?: unknown }).code !== "P2002"
  ) {
    return null;
  }
  const target = (error as { meta?: { target?: unknown } }).meta?.target;
  const fields = Array.isArray(target)
    ? target.map(String).join(",")
    : String(target ?? "");
  if (fields.includes("sku")) {
    return "A variant with this SKU already exists. Give each variant its own SKU (for example, add the size or colour to it).";
  }
  if (fields.includes("slug")) {
    return "Another product already uses this web address (slug). Change the slug slightly and save again.";
  }
  return "That value is already in use. Change it and save again.";
}

function handleError(path: string, error: unknown): never {
  if (error instanceof AuthError) {
    backTo(path, { error: error.message });
  }
  const unique = uniqueViolationMessage(error);
  if (unique) {
    backTo(path, { error: unique });
  }
  throw error;
}

function parseProductForm(formData: FormData) {
  return productSchema.safeParse({
    name: formValue(formData, "name"),
    slug: formValue(formData, "slug") || formValue(formData, "name"),
    description: formValue(formData, "description"),
    fabric: formValue(formData, "fabric"),
    careNotes: formValue(formData, "careNotes"),
    sizeGuide: formValue(formData, "sizeGuide"),
    categoryId: formValue(formData, "categoryId"),
    isActive: formData.get("isActive") === "on",
  });
}

/**
 * Parse one variant row of a product form. `prefix` is like "v0." on
 * the create form or "" on the standalone variant forms. Returns null
 * for a completely empty create-form row (skipped), throws via
 * backTo-style error string otherwise — the caller turns the string
 * into a redirect.
 */
function parseVariantRow(
  formData: FormData,
  prefix: string,
  backPath: string,
): VariantFormInput | null {
  const sku = formValue(formData, `${prefix}sku`);
  if (sku.trim() === "") {
    // On the create form, a row with a size, colour or price typed in
    // but no SKU used to be skipped silently — the owner thought the
    // variant was saved when it never existed. Say so instead. (The
    // standalone add-variant form keeps the plain "enter a SKU" path.)
    if (
      prefix !== "" &&
      (formValue(formData, `${prefix}size`).trim() !== "" ||
        formValue(formData, `${prefix}colour`).trim() !== "" ||
        formValue(formData, `${prefix}price`).trim() !== "")
    ) {
      backTo(backPath, {
        error:
          "One variant row has a size, colour or price but no SKU. Give it a SKU (or clear the row) and save again.",
      });
    }
    return null;
  }
  const pricePaisa = parseRupeesToPaisa(formValue(formData, `${prefix}price`));
  if (pricePaisa === null) {
    backTo(backPath, {
      error: `Variant ${sku}: enter a valid price in rupees (for example 2499 or 2,499.50).`,
    });
  }
  const parsed = variantFormSchema.safeParse({
    sku,
    size: formValue(formData, `${prefix}size`),
    colour: formValue(formData, `${prefix}colour`),
    pricePaisa,
    initialStock: formValue(formData, `${prefix}stock`) || "0",
    isActive: formData.get(`${prefix}active`) === "on",
  });
  if (!parsed.success) {
    backTo(backPath, { error: `Variant ${sku}: ${firstIssue(parsed.error)}` });
  }
  return parsed.data;
}

/** The create form's variant rows are dynamic (VariantRows client
 * component) and report their count in a hidden field; the old fixed
 * five rows could not hold a normal size × colour range. */
function createVariantRowCount(formData: FormData): number {
  const raw = Number(formValue(formData, "variantCount"));
  if (!Number.isInteger(raw) || raw < 1) return 5;
  return Math.min(raw, 50);
}

export async function createProductAction(formData: FormData): Promise<void> {
  const actor = await requireCatalogManager();
  const parsed = parseProductForm(formData);
  if (!parsed.success) {
    backTo("/admin/products/new", { error: firstIssue(parsed.error) });
  }
  const variants: VariantFormInput[] = [];
  const rowCount = createVariantRowCount(formData);
  for (let i = 0; i < rowCount; i += 1) {
    const row = parseVariantRow(formData, `v${i}.`, "/admin/products/new");
    if (row) variants.push(row);
  }
  if (variants.length === 0) {
    backTo("/admin/products/new", {
      error: "Add at least one variant (SKU, price) before saving.",
    });
  }
  // Pictures (2026-11-29): up to 5 file inputs on the create form.
  // Slot 1 is the front, slot 2 is the back, slots 3 to 5 are extras.
  // Validate everything before creating so a bad file never leaves a
  // half finished product behind.
  const imageFiles: Array<{
    data: Uint8Array;
    mime: string;
    extension: string;
    slot: number;
  }> = [];
  for (let slot = 0; slot < 5; slot += 1) {
    const file = formData.get(`image${slot}`);
    if (file instanceof File && file.size > 0) {
      if (!IMAGE_TYPES[file.type]) {
        backTo("/admin/products/new", {
          error: `Picture ${slot + 1} must be a PNG, JPEG or WebP file.`,
        });
      }
      if (file.size > MAX_IMAGE_BYTES) {
        backTo("/admin/products/new", {
          error: `Picture ${slot + 1} is too large (maximum 5 MB).`,
        });
      }
      try {
        // Sniff + strip metadata now (audit MIN-02), still before any
        // product row exists, so a bad file aborts the whole create.
        const prepared = prepareImage(
          new Uint8Array(await file.arrayBuffer()),
          file.type,
        );
        imageFiles.push({
          data: prepared.data,
          mime: prepared.mime,
          extension: prepared.extension,
          slot,
        });
      } catch {
        backTo("/admin/products/new", {
          error: `Picture ${slot + 1} is not a valid PNG, JPEG or WebP image.`,
        });
      }
    }
  }

  let created: Awaited<ReturnType<typeof catalog.createProduct>>;
  try {
    created = await catalog.createProduct(actor.id, parsed.data, variants);
  } catch (error) {
    handleError("/admin/products/new", error);
  }
  let savedPictures = 0;
  for (const { data, mime, extension, slot } of imageFiles) {
    try {
      const alt =
        slot === 0
          ? `${parsed.data.name} front`
          : slot === 1
            ? `${parsed.data.name} back`
            : parsed.data.name;
      await catalog.saveProductImage(
        actor.id,
        created.id,
        { data, mime, extension },
        alt,
      );
      savedPictures += 1;
    } catch {
      backTo(`/admin/products/${created.id}`, {
        error:
          "Product created, but one picture could not be saved. Add it here instead.",
      });
    }
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  backTo(`/admin/products/${created.id}`, {
    notice:
      savedPictures > 0
        ? `Product created with ${savedPictures} picture${savedPictures === 1 ? "" : "s"}.`
        : "Product created.",
  });
}

export async function updateProductAction(formData: FormData): Promise<void> {
  const actor = await requireCatalogManager();
  const id = formValue(formData, "id");
  const path = `/admin/products/${id}`;
  const parsed = parseProductForm(formData);
  if (!parsed.success) {
    backTo(path, { error: firstIssue(parsed.error) });
  }
  try {
    await catalog.updateProduct(actor.id, id, parsed.data);
  } catch (error) {
    handleError(path, error);
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  backTo(path, { notice: "Product saved." });
}

export async function setProductActiveAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireCatalogManager();
  const id = formValue(formData, "id");
  const isActive = formValue(formData, "isActive") === "true";
  try {
    await catalog.setProductActive(actor.id, id, isActive);
  } catch (error) {
    handleError("/admin/products", error);
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  backTo("/admin/products", {
    notice: isActive ? "Product activated." : "Product deactivated.",
  });
}

export async function addVariantAction(formData: FormData): Promise<void> {
  const actor = await requireCatalogManager();
  const productId = formValue(formData, "productId");
  const path = `/admin/products/${productId}`;
  const row = parseVariantRow(formData, "", path);
  if (!row) {
    backTo(path, { error: "Enter the new variant's SKU." });
  }
  try {
    await catalog.addVariant(actor.id, productId, row);
  } catch (error) {
    handleError(path, error);
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  backTo(path, { notice: "Variant added." });
}

export async function updateVariantAction(formData: FormData): Promise<void> {
  const actor = await requireCatalogManager();
  const productId = formValue(formData, "productId");
  const variantId = formValue(formData, "variantId");
  const path = `/admin/products/${productId}`;
  const pricePaisa = parseRupeesToPaisa(formValue(formData, "price"));
  if (pricePaisa === null) {
    backTo(path, { error: "Enter a valid price in rupees." });
  }
  const parsed = variantEditSchema.safeParse({
    sku: formValue(formData, "sku"),
    size: formValue(formData, "size"),
    colour: formValue(formData, "colour"),
    pricePaisa,
    isActive: formData.get("active") === "on",
  });
  if (!parsed.success) {
    backTo(path, { error: firstIssue(parsed.error) });
  }
  try {
    await catalog.updateVariant(actor.id, variantId, parsed.data);
  } catch (error) {
    handleError(path, error);
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  backTo(path, { notice: "Variant saved." });
}

/**
 * Set one variant's stock to an exact level from the product page
 * (owner request, 2026-12-03): the variant rows there showed stock
 * as a read-only box, and the Inventory page only accepted +/−
 * changes, so there was no way to type "there are 40 of these".
 * Guarded by `inventory.manage` — stock still moves only through
 * the inventory service, which records the set in the ledger.
 */
export async function setVariantStockAction(
  formData: FormData,
): Promise<void> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const productId = formValue(formData, "productId");
  const path = `/admin/products/${productId}`;
  try {
    requirePermission(user, "inventory.manage");
  } catch (error) {
    if (error instanceof AuthError) {
      backTo(path, {
        error: "You do not have permission to change stock (inventory.manage).",
      });
    }
    throw error;
  }
  const parsed = stockSetSchema.safeParse({
    variantId: formValue(formData, "variantId"),
    target: formValue(formData, "stock"),
    note: "",
  });
  if (!parsed.success) {
    backTo(path, { error: firstIssue(parsed.error) });
  }
  try {
    const stock = await setStock(
      parsed.data.variantId,
      parsed.data.target,
      user.id,
    );
    revalidatePath("/admin/products");
    revalidatePath("/admin/inventory");
    revalidatePath("/shop");
    backTo(path, { notice: `Stock set. New level: ${stock}.` });
  } catch (error) {
    handleError(path, error);
  }
}

const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export async function uploadProductImageAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireCatalogManager();
  const productId = formValue(formData, "productId");
  const path = `/admin/products/${productId}`;

  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) {
    backTo(path, { error: "Choose an image file to upload." });
  }
  if (!IMAGE_TYPES[file.type]) {
    backTo(path, { error: "Image must be a PNG, JPEG or WebP file." });
  }
  if (file.size > MAX_IMAGE_BYTES) {
    backTo(path, { error: "Image file is too large (maximum 5 MB)." });
  }
  try {
    const prepared = prepareImage(
      new Uint8Array(await file.arrayBuffer()),
      file.type,
    );
    await catalog.saveProductImage(
      actor.id,
      productId,
      { data: prepared.data, mime: prepared.mime, extension: prepared.extension },
      formValue(formData, "alt"),
    );
  } catch (error) {
    handleError(path, error);
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  backTo(path, { notice: "Image uploaded." });
}

export async function deleteProductImageAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireCatalogManager();
  const productId = formValue(formData, "productId");
  const path = `/admin/products/${productId}`;
  try {
    await catalog.deleteProductImage(actor.id, formValue(formData, "imageId"));
  } catch (error) {
    handleError(path, error);
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  backTo(path, { notice: "Image deleted." });
}

export async function moveProductImageAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireCatalogManager();
  const productId = formValue(formData, "productId");
  const path = `/admin/products/${productId}`;
  const direction = formValue(formData, "direction") === "-1" ? -1 : 1;
  try {
    await catalog.moveProductImage(
      actor.id,
      formValue(formData, "imageId"),
      direction as -1 | 1,
    );
  } catch (error) {
    handleError(path, error);
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  backTo(path, { notice: "Image order updated." });
}

/**
 * Tag a product picture with a colour (quick add slice). The shop
 * card shows the pictures of the colour the shopper picks.
 */
export async function setProductImageColourAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireCatalogManager();
  const productId = formValue(formData, "productId");
  const path = `/admin/products/${productId}`;
  try {
    await catalog.setProductImageColour(
      actor.id,
      formValue(formData, "imageId"),
      formValue(formData, "colour") || null,
    );
  } catch (error) {
    handleError(path, error);
  }
  revalidatePath("/shop");
  backTo(path, { notice: "Picture colour saved." });
}
