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
 * The slug comes from the form, so it is never trusted as a redirect
 * target: only a plain product slug shape is honoured, anything else
 * lands on the shop listing instead of wherever the value points.
 */
function reviewRedirect(slug: string, query: string): never {
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    redirect(`/shop/${slug}?${query}#reviews`);
  }
  redirect(`/shop?${query}`);
}

/**
 * Review submission (FR-REV-1..3, owner change 2026-12-15). Any
 * signed-in customer may review any product and the review publishes
 * immediately; the one-review rule and the customer-only rule are
 * enforced in the reviews service. Submissions are rate limited with
 * the same attempt limiter as the auth endpoints, keyed by account
 * and by client IP. The account key does the real anti spam work
 * (one review per product already caps the damage); the IP ceiling
 * is deliberately generous because Pakistani mobile networks put
 * many customers behind one shared address, and a tight IP limit
 * would lock out unrelated shoppers. Every refusal returns to the
 * form with a clear message, never the generic error page.
 */
export async function submitReviewAction(formData: FormData): Promise<void> {
  const slug = formValue(formData, "slug");
  const productId = formValue(formData, "productId");
  const user = await getCurrentUser();
  if (!user) {
    const next = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
      ? `/shop/${slug}`
      : "/shop";
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }
  const ip = await getClientIp();
  const userKey = `review:${user.id}`;
  const ipKey = `review-ip:${ip}`;
  if (
    (await lockoutRemainingMs(userKey)) > 0 ||
    (await lockoutRemainingMs(ipKey)) > 0
  ) {
    reviewRedirect(
      slug,
      `reviewError=${encodeURIComponent(
        "Too many reviews in a short time. Please wait a few minutes and try again.",
      )}`,
    );
  }
  await recordFailure(userKey, 20);
  await recordFailure(ipKey, 60);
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
      { removePhotos: formValue(formData, "removePhotos") === "true" },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      reviewRedirect(
        slug,
        `reviewError=${encodeURIComponent(error.message)}`,
      );
    }
    console.error("Review submission failed", error);
    reviewRedirect(
      slug,
      `reviewError=${encodeURIComponent(
        "Your review could not be saved just now. Please try again in a few minutes.",
      )}`,
    );
  }
  reviewRedirect(slug, "review=thanks");
}
