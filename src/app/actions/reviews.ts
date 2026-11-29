"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { AuthError } from "@/server/auth/permissions";
import * as reviewsService from "@/server/services/reviews";

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Review submission (FR-REV-1..3). Eligibility (delivered order
 * containing the product), the one-review rule and the 7 day edit
 * window are enforced in the reviews service; this action only
 * collects the form and routes the result back to the product page.
 */
export async function submitReviewAction(formData: FormData): Promise<void> {
  const slug = formValue(formData, "slug");
  const productId = formValue(formData, "productId");
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/shop/${slug}`)}`);
  }
  const photos = formData
    .getAll("photos")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);
  try {
    await reviewsService.submitReview(
      user.id,
      productId,
      {
        rating: Number(formValue(formData, "rating")),
        body: formValue(formData, "body"),
      },
      photos,
    );
  } catch (error) {
    if (error instanceof AuthError) {
      redirect(
        `/shop/${slug}?reviewError=${encodeURIComponent(error.message)}#reviews`,
      );
    }
    throw error;
  }
  redirect(`/shop/${slug}?review=thanks#reviews`);
}
