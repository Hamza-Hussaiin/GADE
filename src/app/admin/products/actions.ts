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
import { sniffVideo } from "@/server/video-data";
import { createDirectVideoUpload } from "@/server/storage";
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
    discountPercent: formValue(formData, "discountPercent"),
    // One hidden input per colour from the Colours editor; the
    // schema trims, dedupes and caps the list.
    colours: formData
      .getAll("colourName")
      .map((value) => (typeof value === "string" ? value : "")),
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
  // Zero is a real answer now: the Variants section starts empty and
  // a product with no variants saves fine (owner request, 2026-12-03).
  if (!Number.isInteger(raw) || raw < 0) return 5;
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
  // No minimum any more (owner request, 2026-12-03): variants are
  // added only when the owner presses Add variant. A product with
  // none still saves and shows in the shop; it simply cannot be
  // bought until a variant exists.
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

  // Per-colour pictures (owner request, 2026-12-03): one group of
  // three slots per declared colour, named cimg.<i>.<slot> with the
  // colour itself in cimgColour.<i>. Validated and prepared up front,
  // exactly like the shared pictures, then saved already tagged with
  // their colour — the group is the tag, nothing is typed by hand.
  const colourImageFiles: Array<{
    data: Uint8Array;
    mime: string;
    extension: string;
    colour: string;
    slot: number;
  }> = [];
  for (let i = 0; i < parsed.data.colours.length; i += 1) {
    const colour = formValue(formData, `cimgColour.${i}`) || parsed.data.colours[i];
    if (!colour) continue;
    for (let slot = 0; slot < 3; slot += 1) {
      const file = formData.get(`cimg.${i}.${slot}`);
      if (file instanceof File && file.size > 0) {
        if (!IMAGE_TYPES[file.type]) {
          backTo("/admin/products/new", {
            error: `The ${colour} picture ${slot + 1} must be a PNG, JPEG or WebP file.`,
          });
        }
        if (file.size > MAX_IMAGE_BYTES) {
          backTo("/admin/products/new", {
            error: `The ${colour} picture ${slot + 1} is too large (maximum 5 MB).`,
          });
        }
        try {
          const prepared = prepareImage(
            new Uint8Array(await file.arrayBuffer()),
            file.type,
          );
          colourImageFiles.push({
            data: prepared.data,
            mime: prepared.mime,
            extension: prepared.extension,
            colour,
            slot,
          });
        } catch {
          backTo("/admin/products/new", {
            error: `The ${colour} picture ${slot + 1} is not a valid PNG, JPEG or WebP image.`,
          });
        }
      }
    }
  }

  let created: Awaited<ReturnType<typeof catalog.createProduct>>;
  try {
    created = await catalog.createProduct(actor.id, parsed.data, variants);
  } catch (error) {
    if (error instanceof AuthError || uniqueViolationMessage(error)) {
      handleError("/admin/products/new", error);
    }
    // Creation is the one step that must never strand the owner on
    // the generic error page with the whole form lost. Keep the
    // technical detail in the server log and return an actionable
    // message to the form for every other failure.
    console.error("[products] product creation failed", error);
    backTo("/admin/products/new", {
      error:
        "The product could not be created. Check the details and pictures, then try again. If it keeps happening, note the time and contact support.",
    });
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
  for (const { data, mime, extension, colour, slot } of colourImageFiles) {
    try {
      const alt =
        slot === 0
          ? `${parsed.data.name} in ${colour}, front`
          : slot === 1
            ? `${parsed.data.name} in ${colour}, back`
            : `${parsed.data.name} in ${colour}`;
      await catalog.saveProductImage(
        actor.id,
        created.id,
        { data, mime, extension },
        alt,
        colour,
      );
      savedPictures += 1;
    } catch {
      backTo(`/admin/products/${created.id}`, {
        error:
          "Product created, but one colour picture could not be saved. Add it here instead.",
      });
    }
  }
  // Optional size chart picture (owner request, 2026-12-03): saved
  // through the same image pipeline as the photos.
  const chartFile = formData.get("sizeChart");
  if (chartFile instanceof File && chartFile.size > 0) {
    try {
      if (!IMAGE_TYPES[chartFile.type] || chartFile.size > MAX_IMAGE_BYTES) {
        throw new Error("invalid chart");
      }
      const prepared = prepareImage(
        new Uint8Array(await chartFile.arrayBuffer()),
        chartFile.type,
      );
      await catalog.saveProductSizeChart(actor.id, created.id, {
        data: prepared.data,
        mime: prepared.mime,
        extension: prepared.extension,
      });
    } catch {
      backTo(`/admin/products/${created.id}`, {
        error:
          "Product created, but the size chart could not be saved. Add it here instead.",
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

/**
 * The edit page's ONE save (owner request, 2026-12-03): the details,
 * the colours and every variant row arrive in a single form and are
 * applied together. Before this, the page was a stack of small forms
 * (Save details, Save variant per row, Add variant), and the owner
 * edited fields, scrolled to the end, found no Save there and lost
 * the changes — "not able to change settings after initial settings".
 * Every row is validated BEFORE anything is written, so a bad price
 * or a doubled SKU refuses the whole save with a plain message
 * instead of half-applying it. Stock still only moves through the
 * inventory service, and only when the typed level actually changed
 * (which additionally needs inventory.manage, as before).
 */
export async function saveProductAction(formData: FormData): Promise<void> {
  const actor = await requireCatalogManager();
  const id = formValue(formData, "id");
  const path = `/admin/products/${id}`;
  const parsed = parseProductForm(formData);
  if (!parsed.success) {
    backTo(path, { error: firstIssue(parsed.error) });
  }
  const product = await catalog.getProductAdmin(id);
  if (!product) {
    backTo("/admin/products", { error: "That product no longer exists." });
  }

  // ---- Validate the existing variant rows.
  const existingRaw = Number(formValue(formData, "existingVariantCount"));
  const existingCount =
    Number.isInteger(existingRaw) && existingRaw > 0
      ? Math.min(existingRaw, 200)
      : 0;
  interface ExistingUpdate {
    variantId: string;
    currentStock: number;
    target: number;
    data: {
      sku: string;
      size: string | null;
      colour: string | null;
      pricePaisa: number;
      isActive: boolean;
    };
  }
  const updates: ExistingUpdate[] = [];
  const removals: string[] = [];
  const submittedSkus = new Set<string>();
  let anyStockChange = false;
  for (let i = 0; i < existingCount; i += 1) {
    const variantId = formValue(formData, `ev.${i}.id`);
    const variant = product.variants.find((v) => v.id === variantId);
    if (!variant) {
      backTo(path, {
        error:
          "One variant on this page no longer exists. Reload the page and save again.",
      });
    }
    // A row marked for removal (owner request, 2026-12-03) needs no
    // field validation at all — it is deleted on apply, and its SKU
    // becomes free for the other rows in this same save.
    if (formData.get(`ev.${i}.removed`) === "on") {
      removals.push(variantId);
      continue;
    }
    const pricePaisa = parseRupeesToPaisa(formValue(formData, `ev.${i}.price`));
    if (pricePaisa === null) {
      backTo(path, {
        error: `Variant ${variant.sku}: enter a valid price in rupees.`,
      });
    }
    const rowParsed = variantEditSchema.safeParse({
      sku: formValue(formData, `ev.${i}.sku`),
      size: formValue(formData, `ev.${i}.size`),
      colour: formValue(formData, `ev.${i}.colour`),
      pricePaisa,
      isActive: formData.get(`ev.${i}.active`) === "on",
    });
    if (!rowParsed.success) {
      backTo(path, {
        error: `Variant ${variant.sku}: ${firstIssue(rowParsed.error)}`,
      });
    }
    const stockParsed = stockSetSchema.safeParse({
      variantId,
      target: formValue(formData, `ev.${i}.stock`),
      note: "",
    });
    if (!stockParsed.success) {
      backTo(path, {
        error: `Variant ${variant.sku}: ${firstIssue(stockParsed.error)}`,
      });
    }
    if (submittedSkus.has(rowParsed.data.sku)) {
      backTo(path, {
        error: `Two variants on this page use the SKU ${rowParsed.data.sku}. Give each variant its own SKU and save again.`,
      });
    }
    submittedSkus.add(rowParsed.data.sku);
    if (stockParsed.data.target !== variant.stock) {
      anyStockChange = true;
    }
    updates.push({
      variantId,
      currentStock: variant.stock,
      target: stockParsed.data.target,
      data: rowParsed.data,
    });
  }

  // ---- Validate the new variant rows (blank SKUs are generated,
  // exactly as the standalone add-variant form does).
  const newRaw = Number(formValue(formData, "newVariantCount"));
  const newCount =
    Number.isInteger(newRaw) && newRaw > 0 ? Math.min(newRaw, 50) : 0;
  const takenSkus = new Set<string>([
    ...product.variants
      .filter((v) => !removals.includes(v.id))
      .map((v) => v.sku),
    ...submittedSkus,
  ]);
  const newRows: VariantFormInput[] = [];
  for (let i = 0; i < newCount; i += 1) {
    const prefix = `nv.${i}.`;
    const hasContent =
      formValue(formData, `${prefix}size`).trim() !== "" ||
      formValue(formData, `${prefix}colour`).trim() !== "" ||
      formValue(formData, `${prefix}price`).trim() !== "";
    if (formValue(formData, `${prefix}sku`).trim() === "" && hasContent) {
      const base =
        [formValue(formData, `${prefix}colour`), formValue(formData, `${prefix}size`)]
          .map((part) => part.trim().toUpperCase().replace(/\s+/g, "-"))
          .filter(Boolean)
          .join("-") || "VARIANT";
      let candidate = base;
      for (let suffix = 2; takenSkus.has(candidate); suffix += 1) {
        candidate = `${base}-${suffix}`;
      }
      formData.set(`${prefix}sku`, candidate);
    }
    const row = parseVariantRow(formData, prefix, path);
    if (!row) {
      continue;
    }
    if (submittedSkus.has(row.sku)) {
      backTo(path, {
        error: `Two variants on this page use the SKU ${row.sku}. Give each variant its own SKU and save again.`,
      });
    }
    submittedSkus.add(row.sku);
    takenSkus.add(row.sku);
    newRows.push(row);
  }

  if (anyStockChange) {
    try {
      requirePermission(actor, "inventory.manage");
    } catch (error) {
      handleError(path, error);
    }
  }

  // ---- Apply: details + colours, then removals (they free their
  // SKUs for the rows below), then variant rows, then new rows.
  try {
    await catalog.updateProduct(actor.id, id, parsed.data);
    for (const variantId of removals) {
      await catalog.removeVariant(actor.id, variantId);
    }
    for (const update of updates) {
      await catalog.updateVariant(actor.id, update.variantId, update.data);
      if (update.target !== update.currentStock) {
        await setStock(update.variantId, update.target, actor.id);
      }
    }
    for (const row of newRows) {
      await catalog.addVariant(actor.id, id, row);
    }
  } catch (error) {
    handleError(path, error);
  }
  revalidatePath("/admin/products");
  revalidatePath("/admin/inventory");
  revalidatePath("/shop");
  backTo(path, {
    notice:
      removals.length > 0
        ? `Product saved. All your changes are updated. ${removals.length} variant${removals.length === 1 ? "" : "s"} removed.`
        : "Product saved. All your changes are updated.",
  });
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
  // A blank SKU is no longer a dead end (owner request, 2026-12-03):
  // make one from the colour and size, the same suggestion the New
  // Product form offers, with a numeric suffix when it is taken.
  if (formValue(formData, "sku").trim() === "") {
    const base =
      [formValue(formData, "colour"), formValue(formData, "size")]
        .map((part) => part.trim().toUpperCase().replace(/\s+/g, "-"))
        .filter(Boolean)
        .join("-") || "VARIANT";
    const product = await catalog.getProductAdmin(productId);
    const taken = new Set((product?.variants ?? []).map((v) => v.sku));
    let candidate = base;
    for (let suffix = 2; taken.has(candidate); suffix += 1) {
      candidate = `${base}-${suffix}`;
    }
    formData.set("sku", candidate);
  }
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
  // Stock (owner fix round 3, 2026-12-03): the variant form carries a
  // Stock box, but Save variant used to ignore it — the owner typed a
  // new level, pressed Save, saw "Variant saved." and the stock never
  // changed; only the separate Set stock button applied it, which he
  // reasonably never connected to the box. Save now saves the WHOLE
  // row: when the typed level differs from the current one it is set
  // through the inventory service (ledger entry included), which
  // additionally needs inventory.manage. The separate Set stock
  // button and its action are removed — one button, one meaning.
  const stockParsed = stockSetSchema.safeParse({
    variantId,
    target: formValue(formData, "stock"),
    note: "",
  });
  if (!stockParsed.success) {
    backTo(path, { error: firstIssue(stockParsed.error) });
  }
  try {
    const product = await catalog.getProductAdmin(productId);
    const variant = product?.variants.find((v) => v.id === variantId);
    if (!variant) {
      backTo(path, { error: "That variant no longer exists." });
    }
    const stockChanged = variant.stock !== stockParsed.data.target;
    if (stockChanged) {
      requirePermission(actor, "inventory.manage");
    }
    await catalog.updateVariant(actor.id, variantId, parsed.data);
    if (stockChanged) {
      await setStock(variantId, stockParsed.data.target, actor.id);
    }
  } catch (error) {
    handleError(path, error);
  }
  revalidatePath("/admin/products");
  revalidatePath("/admin/inventory");
  revalidatePath("/shop");
  backTo(path, { notice: "Variant saved." });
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
      // The upload form's colour picker (blank = shared picture).
      formValue(formData, "colour") || null,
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

/**
 * Size chart actions (owner request, 2026-12-03). The chart is an
 * ordinary image upload with its own slot on the product.
 */
export async function uploadSizeChartAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireCatalogManager();
  const productId = formValue(formData, "productId");
  const path = `/admin/products/${productId}`;

  const file = formData.get("sizeChart");
  if (!(file instanceof File) || file.size === 0) {
    backTo(path, { error: "Choose a size chart image to upload." });
  }
  if (!IMAGE_TYPES[file.type]) {
    backTo(path, { error: "The size chart must be a PNG, JPEG or WebP file." });
  }
  if (file.size > MAX_IMAGE_BYTES) {
    backTo(path, { error: "Size chart file is too large (maximum 5 MB)." });
  }
  try {
    const prepared = prepareImage(
      new Uint8Array(await file.arrayBuffer()),
      file.type,
    );
    await catalog.saveProductSizeChart(actor.id, productId, {
      data: prepared.data,
      mime: prepared.mime,
      extension: prepared.extension,
    });
  } catch (error) {
    handleError(path, error);
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  backTo(path, { notice: "Size chart uploaded." });
}

export async function deleteSizeChartAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireCatalogManager();
  const productId = formValue(formData, "productId");
  const path = `/admin/products/${productId}`;
  try {
    await catalog.deleteProductSizeChart(actor.id, productId);
  } catch (error) {
    handleError(path, error);
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  backTo(path, { notice: "Size chart removed." });
}

/**
 * Product video actions (owner request, 2026-12-03). Two upload
 * routes, one stored result:
 *
 * - uploadProductVideoAction takes the file itself — used on local
 *   storage, where the site's own disk keeps it. Capped at 25 MB,
 *   just under the server action body limit.
 * - On the live site the browser uploads straight to Cloudinary
 *   (a video would never fit through the host's request cap):
 *   getVideoUploadSignatureAction signs the upload, and
 *   saveProductVideoUrlAction persists the returned URL after the
 *   service has checked it belongs to this store's cloud.
 */
const MAX_VIDEO_FORM_BYTES = 25 * 1024 * 1024;

export async function uploadProductVideoAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireCatalogManager();
  const productId = formValue(formData, "productId");
  const path = `/admin/products/${productId}`;

  const file = formData.get("video");
  if (!(file instanceof File) || file.size === 0) {
    backTo(path, { error: "Choose a video file to upload." });
  }
  if (file.size > MAX_VIDEO_FORM_BYTES) {
    backTo(path, { error: "Video file is too large (maximum 25 MB here)." });
  }
  const data = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffVideo(data);
  if (!sniffed) {
    backTo(path, { error: "That file is not an MP4, WebM or MOV video." });
  }
  try {
    await catalog.saveProductVideo(actor.id, productId, {
      data,
      extension: sniffed.extension,
    });
  } catch (error) {
    handleError(path, error);
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  backTo(path, { notice: "Video uploaded." });
}

export async function getVideoUploadSignatureAction(): Promise<ReturnType<
  typeof createDirectVideoUpload
>> {
  await requireCatalogManager();
  return createDirectVideoUpload();
}

export async function saveProductVideoUrlAction(
  productId: string,
  url: string,
): Promise<{ ok: boolean; error?: string }> {
  const actor = await requireCatalogManager();
  try {
    await catalog.setProductVideoUrl(actor.id, productId, url);
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "The video could not be saved." };
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  return { ok: true };
}

export async function deleteProductVideoAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireCatalogManager();
  const productId = formValue(formData, "productId");
  const path = `/admin/products/${productId}`;
  try {
    await catalog.deleteProductVideo(actor.id, productId);
  } catch (error) {
    handleError(path, error);
  }
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  backTo(path, { notice: "Video removed." });
}
