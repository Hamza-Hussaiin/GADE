"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { requirePermission } from "@/server/auth/permissions";
import * as reviewsService from "@/server/services/reviews";

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Review management (FR-REV-4, owner change 2026-12-15). Reviews
 * publish immediately; staff with reviews.moderate hide, unhide or
 * delete them from the manage list.
 */
export async function setReviewVisibilityAction(
  formData: FormData,
): Promise<void> {
  const user = await requireUser();
  requirePermission(user, "reviews.moderate");
  const visible = formValue(formData, "visible") === "true";
  await reviewsService.setReviewVisibility(
    user.id,
    formValue(formData, "reviewId"),
    visible,
  );
  revalidatePath("/admin/reviews");
  const slug = formValue(formData, "productSlug");
  if (slug) revalidatePath(`/shop/${slug}`);
  redirect("/admin/reviews");
}

export async function deleteReviewAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  requirePermission(user, "reviews.moderate");
  await reviewsService.deleteReview(user.id, formValue(formData, "reviewId"));
  revalidatePath("/admin/reviews");
  const slug = formValue(formData, "productSlug");
  if (slug) revalidatePath(`/shop/${slug}`);
  redirect("/admin/reviews");
}
