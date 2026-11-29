"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { AuthError, requirePermission } from "@/server/auth/permissions";
import * as reviewsService from "@/server/services/reviews";

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** Review moderation (FR-REV-4): approve publishes, reject hides. */
export async function moderateReviewAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  requirePermission(user, "reviews.moderate");
  const decision = formValue(formData, "decision");
  if (decision !== "approved" && decision !== "rejected") {
    throw new AuthError("VALIDATION", "Unknown moderation decision.");
  }
  await reviewsService.moderateReview(user.id, formValue(formData, "reviewId"), decision);
  revalidatePath("/admin/reviews");
  revalidatePath("/shop");
}
