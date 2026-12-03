"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { User } from "@prisma/client";
import { getCurrentUser } from "@/server/auth/session";
import { AuthError, requirePermission } from "@/server/auth/permissions";
import { firstIssue } from "@/server/auth/validation";
import { categorySchema } from "@/server/catalog-schemas";
import * as catalog from "@/server/services/catalog";

/**
 * Category admin Server Actions (M2). Every action re-checks
 * `categories.manage` server-side; mutations are audit-logged inside
 * the catalog service. Results return via `?notice=` / `?error=`.
 */

function backTo(message: { notice?: string; error?: string }): never {
  const params = new URLSearchParams();
  if (message.notice) params.set("notice", message.notice);
  if (message.error) params.set("error", message.error);
  const query = params.toString();
  redirect(query ? `/admin/categories?${query}` : "/admin/categories");
}

async function requireCategoryManager(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  try {
    return requirePermission(user, "categories.manage");
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: "You do not have permission to manage categories." });
    }
    throw error;
  }
}

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function parseCategoryForm(formData: FormData) {
  return categorySchema.safeParse({
    name: formValue(formData, "name"),
    // Blank slug = auto-generate from the name (the schema slugifies).
    slug: formValue(formData, "slug") || formValue(formData, "name"),
    parentId: formValue(formData, "parentId"),
    sortOrder: formValue(formData, "sortOrder") || "0",
    isActive: formData.get("isActive") === "on",
  });
}

function handleError(error: unknown): never {
  if (error instanceof AuthError) {
    backTo({ error: error.message });
  }
  // A reused slug used to crash to the generic error page (P2002).
  if (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2002"
  ) {
    backTo({
      error:
        "Another category already uses this web address (slug). Change the slug slightly and save again.",
    });
  }
  throw error;
}

export async function createCategoryAction(formData: FormData): Promise<void> {
  const actor = await requireCategoryManager();
  const parsed = parseCategoryForm(formData);
  if (!parsed.success) {
    backTo({ error: firstIssue(parsed.error) });
  }
  try {
    await catalog.createCategory(actor.id, parsed.data);
  } catch (error) {
    handleError(error);
  }
  revalidatePath("/admin/categories");
  revalidatePath("/shop");
  backTo({ notice: "Category created." });
}

export async function updateCategoryAction(formData: FormData): Promise<void> {
  const actor = await requireCategoryManager();
  const id = formValue(formData, "id");
  const parsed = parseCategoryForm(formData);
  if (!parsed.success) {
    backTo({ error: firstIssue(parsed.error) });
  }
  try {
    await catalog.updateCategory(actor.id, id, parsed.data);
  } catch (error) {
    handleError(error);
  }
  revalidatePath("/admin/categories");
  revalidatePath("/shop");
  backTo({ notice: "Category saved." });
}

export async function setCategoryActiveAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireCategoryManager();
  const id = formValue(formData, "id");
  const isActive = formValue(formData, "isActive") === "true";
  try {
    await catalog.setCategoryActive(actor.id, id, isActive);
  } catch (error) {
    handleError(error);
  }
  revalidatePath("/admin/categories");
  revalidatePath("/shop");
  backTo({ notice: isActive ? "Category activated." : "Category deactivated." });
}
