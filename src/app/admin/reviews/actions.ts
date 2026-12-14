"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { AuthError, requirePermission } from "@/server/auth/permissions";
import * as reviewsService from "@/server/services/reviews";

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Review management (FR-REV-4, owner change 2026-12-15). Reviews
 * publish immediately; staff with reviews.moderate hide, unhide or
 * delete them from the manage list. A stale page, a double submit or
 * a crafted call without the permission returns to the list with a
 * clear message instead of the generic error page, and changes
 * nothing.
 */
async function manageReview(
  formData: FormData,
  run: (userId: string, reviewId: string) => Promise<void>,
): Promise<void> {
  try {
    const user = await requireUser();
    requirePermission(user, "reviews.moderate");
    await run(user.id, formValue(formData, "reviewId"));
  } catch (error) {
    if (error instanceof AuthError) {
      redirect(
        `/admin/reviews?error=${encodeURIComponent(error.message)}`,
      );
    }
    throw error;
  }
  revalidatePath("/admin/reviews");
  const slug = formValue(formData, "productSlug");
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    revalidatePath(`/shop/${slug}`);
  }
  redirect("/admin/reviews");
}

export async function setReviewVisibilityAction(
  formData: FormData,
): Promise<void> {
  const visible = formValue(formData, "visible") === "true";
  await manageReview(formData, (userId, reviewId) =>
    reviewsService.setReviewVisibility(userId, reviewId, visible),
  );
}

export async function deleteReviewAction(formData: FormData): Promise<void> {
  await manageReview(formData, (userId, reviewId) =>
    reviewsService.deleteReview(userId, reviewId),
  );
}
