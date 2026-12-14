import type { Review, Role } from "@prisma/client";
import { getDb } from "@/server/db";
import { AuthError } from "@/server/auth/permissions";
import { logAudit } from "@/server/auth/audit";
import { saveCustomerPhoto } from "@/server/photos";

/**
 * Reviews (FR-REV-1..5, owner change 2026-12-15). Any signed-in
 * customer may review any product; no purchase is required and there
 * is no verified purchase badge (owner decision: every review looks
 * the same). One review per customer per product; submitting again
 * edits it in place. Reviews publish immediately (status approved).
 * Staff with reviews.moderate manage the list from admin: hide
 * (status rejected, invisible on the storefront and excluded from
 * averages), unhide, or delete. The legacy pending status only
 * remains on reviews written before this change; they stay invisible
 * until a moderator publishes them from the manage list, or their
 * author edits them (an edit publishes straight away).
 */

export const MAX_REVIEW_PHOTOS = 3;

function requireDb() {
  const db = getDb();
  if (!db) {
    throw new AuthError(
      "UNAVAILABLE",
      "Reviews are unavailable until a database is connected.",
    );
  }
  return db;
}

export async function getOwnReview(
  userId: string,
  productId: string,
): Promise<Review | null> {
  const db = getDb();
  if (!db) return null;
  return db.review.findFirst({ where: { userId, productId } });
}

export interface ReviewInput {
  rating: number;
  body: string;
}

/**
 * Create the review, or update the customer's existing review for the
 * product in place. Either way it is published immediately. Only
 * customer accounts may review; staff and super admin accounts manage
 * reviews in admin instead.
 */
export async function submitReview(
  actor: { id: string; role: Role },
  productId: string,
  input: ReviewInput,
  photoFiles: File[],
): Promise<Review> {
  const db = requireDb();
  if (actor.role !== "customer") {
    throw new AuthError(
      "FORBIDDEN",
      "Reviews are written from customer accounts.",
    );
  }
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    throw new AuthError("VALIDATION", "Choose a star rating between 1 and 5.");
  }
  if (photoFiles.length > MAX_REVIEW_PHOTOS) {
    throw new AuthError("VALIDATION", "A review can have at most 3 photos.");
  }
  if (input.body.trim().length > 1000) {
    throw new AuthError("VALIDATION", "A review can be at most 1000 characters.");
  }
  const product = await db.product.findUnique({
    where: { id: productId },
    select: { id: true },
  });
  if (!product) {
    throw new AuthError("VALIDATION", "This product could not be found.");
  }

  const existing = await getOwnReview(actor.id, productId);

  const photoUrls: string[] = [];
  for (const file of photoFiles) {
    photoUrls.push(await saveCustomerPhoto(file, "reviews"));
  }

  if (existing) {
    const updated = await db.review.update({
      where: { id: existing.id },
      data: {
        rating: input.rating,
        body: input.body.trim(),
        photoUrls: photoUrls.length > 0 ? photoUrls : existing.photoUrls,
        photoUrl: null,
        status: "approved",
      },
    });
    await logAudit({
      actorId: actor.id,
      action: "review.update",
      entity: "review",
      entityId: updated.id,
      newValue: { productId, rating: input.rating },
    });
    return updated;
  }

  const created = await db.review.create({
    data: {
      productId,
      userId: actor.id,
      rating: input.rating,
      body: input.body.trim(),
      photoUrls,
      status: "approved",
    },
  });
  await logAudit({
    actorId: actor.id,
    action: "review.create",
    entity: "review",
    entityId: created.id,
    newValue: { productId, rating: input.rating },
  });
  return created;
}

/** Rating summary over published reviews (FR-REV-5). */
export interface RatingSummary {
  count: number;
  average: number;
  distribution: [number, number, number, number, number]; // 5,4,3,2,1 stars
}

export function summarizeRatings(ratings: number[]): RatingSummary {
  const distribution: RatingSummary["distribution"] = [0, 0, 0, 0, 0];
  let sum = 0;
  for (const rating of ratings) {
    sum += rating;
    if (rating >= 1 && rating <= 5) distribution[5 - rating] += 1;
  }
  return {
    count: ratings.length,
    average: ratings.length ? sum / ratings.length : 0,
    distribution,
  };
}

/* ----------------------------- admin manage ---------------------------- */

export interface AdminReview extends Review {
  productName: string;
  productSlug: string;
  authorName: string | null;
}

/** Every review for the admin manage list, newest first. */
export async function listReviewsForAdmin(): Promise<AdminReview[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db.review.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      product: { select: { name: true, slug: true } },
      user: { select: { name: true } },
    },
  });
  return rows.map((row) => ({
    ...row,
    productName: row.product.name,
    productSlug: row.product.slug,
    authorName: row.user?.name ?? null,
  }));
}

/** Published review count for the admin dashboard tile. */
export async function countPublishedReviews(): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  return db.review.count({ where: { status: "approved" } });
}

/**
 * Show or hide a review. Hidden reviews (status rejected) never
 * appear on the storefront and do not count in the average.
 */
export async function setReviewVisibility(
  actorId: string,
  reviewId: string,
  visible: boolean,
): Promise<void> {
  const db = requireDb();
  const review = await db.review.findUnique({ where: { id: reviewId } });
  if (!review) throw new AuthError("VALIDATION", "Review not found.");
  const status = visible ? "approved" : "rejected";
  await db.review.update({ where: { id: reviewId }, data: { status } });
  await logAudit({
    actorId,
    action: visible ? "review.unhide" : "review.hide",
    entity: "review",
    entityId: reviewId,
    oldValue: { status: review.status },
    newValue: { status },
  });
}

/** Permanently delete a review (audit keeps a snapshot). */
export async function deleteReview(
  actorId: string,
  reviewId: string,
): Promise<void> {
  const db = requireDb();
  const review = await db.review.findUnique({ where: { id: reviewId } });
  if (!review) throw new AuthError("VALIDATION", "Review not found.");
  await logAudit({
    actorId,
    action: "review.delete",
    entity: "review",
    entityId: reviewId,
    oldValue: {
      productId: review.productId,
      userId: review.userId,
      rating: review.rating,
      status: review.status,
    },
  });
  await db.review.delete({ where: { id: reviewId } });
}
