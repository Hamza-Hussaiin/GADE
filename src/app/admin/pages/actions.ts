"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { AuthError } from "@/server/auth/permissions";
import * as pagesService from "@/server/services/pages";

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function requireSuperAdmin(user: { role: string }): void {
  if (user.role !== "super_admin") {
    throw new AuthError("FORBIDDEN", "Page content is Super Admin only.");
  }
}

/** Save edited page content (FR-ADM-2); the old version is kept. */
export async function updatePageAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  requireSuperAdmin(user);
  const slug = formValue(formData, "slug");
  try {
    await pagesService.updatePageContent(
      user.id,
      slug,
      formValue(formData, "title"),
      formValue(formData, "body"),
    );
  } catch (error) {
    if (error instanceof AuthError) {
      redirect(
        `/admin/pages/${slug}?error=${encodeURIComponent(error.message)}`,
      );
    }
    throw error;
  }
  revalidatePath(`/pages/${slug}`);
  revalidatePath(`/admin/pages/${slug}`);
  redirect(`/admin/pages/${slug}?notice=${encodeURIComponent("Page saved. The previous version is kept below.")}`);
}

/** Restore an older version (FR-ADM-2 version history). */
export async function restorePageVersionAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  requireSuperAdmin(user);
  const slug = formValue(formData, "slug");
  await pagesService.restorePageVersion(user.id, formValue(formData, "versionId"));
  revalidatePath(`/pages/${slug}`);
  revalidatePath(`/admin/pages/${slug}`);
  redirect(`/admin/pages/${slug}?notice=${encodeURIComponent("Version restored.")}`);
}
