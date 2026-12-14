"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { AuthError } from "@/server/auth/permissions";
import {
  getClientIp,
  lockoutRemainingMs,
  recordFailure,
} from "@/server/auth/rate-limit";
import * as reviewsService from "@/server/services/reviews";

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Review submission (FR-REV-1..3, owner change 2026-12-15). Any
 * signed-in customer may review any product and the review publishes
 * immediately; the one-review rule and the customer-only rule are
 * enforced in the reviews service. Submissions are rate limited with
 * the same attempt limiter as the auth endpoints, keyed by account
 * and by client IP, so a spam burst locks the account and the
 * network, not the product.
 */
export async function submitReviewAction(formData: FormData): Promise<void> {
  const slug = formValue(formData, "slug");
  const productId = formValue(formData, "productId");
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/shop/${slug}`)}`);
  }
  const ip = await getClientIp();
  const userKey = `review:${user.id}`;
  const ipKey = `review-ip:${ip}`;
  if (
    (await lockoutRemainingMs(userKey)) > 0 ||
    (await lockoutRemainingMs(ipKey)) > 0
  ) {
    redirect(
      `/shop/${slug}?reviewError=${encodeURIComponent(
        "Too many reviews in a short time. Please wait a few minutes and try again.",
      )}#reviews`,
    );
  }
  await recordFailure(userKey, 10);
  await recordFailure(ipKey, 20);
  const photos = formData
    .getAll("photos")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);
  try {
    await reviewsService.submitReview(
      { id: user.id, role: user.role },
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
