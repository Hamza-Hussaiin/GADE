import type { Review } from "@prisma/client";
import { getDb } from "@/server/db";
import { AuthError } from "@/server/auth/permissions";
import { logAudit } from "@/server/auth/audit";
import { saveCustomerPhoto } from "@/server/photos";

/**
 * Reviews (FR-REV-1..5, final slice). A customer may review a product
 * only when one of their Delivered orders contains it; one review per
 * customer per product, editable for 7 days; every review enters the
 * moderation queue (status pending) until staff with reviews.moderate
 * approve it. Approved reviews are read through catalog.getApprovedReviews.
 */

const EDIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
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

/** True when the user has a delivered order containing the product. */
export async function canReviewProduct(
  userId: string,
  productId: string,
): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  const order = await db.order.findFirst({
    where: {
      userId,
      status: "delivered",
      items: { some: { variant: { productId } } },
    },
    select: { id: true },
  });
  return order !== null;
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
 * Create the review, or update it when it is still inside the 7 day
 * edit window. Either way it (re)enters moderation as pending.
 */
export async function submitReview(
  userId: string,
  productId: string,
  input: ReviewInput,
  photoFiles: File[],
): Promise<Review> {
  const db = requireDb();
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    throw new AuthError("VALIDATION", "Choose a star rating between 1 and 5.");
  }
  if (photoFiles.length > MAX_REVIEW_PHOTOS) {
    throw new AuthError("VALIDATION", "A review can have at most 3 photos.");
  }
  if (input.body.trim().length > 1000) {
    throw new AuthError("VALIDATION", "A review can be at most 1000 characters.");
  }
  if (!(await canReviewProduct(userId, productId))) {
    throw new AuthError(
      "FORBIDDEN",
      "You can review this product after an order containing it is delivered.",
    );
  }

  // Audit MIN-08: check the edit window BEFORE saving any photos —
  // the old order wrote the files first, so a rejected edit orphaned
  // them on disk.
  const existing = await getOwnReview(userId, productId);
  if (existing) {
    if (Date.now() - existing.createdAt.getTime() > EDIT_WINDOW_MS) {
      throw new AuthError(
        "VALIDATION",
        "This review can no longer be edited (7 day window).",
      );
    }
  }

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
        status: "pending",
      },
    });
    await logAudit({
      actorId: userId,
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
      userId,
      rating: input.rating,
      body: input.body.trim(),
      photoUrls,
      status: "pending",
    },
  });
  await logAudit({
    actorId: userId,
    action: "review.create",
    entity: "review",
    entityId: created.id,
    newValue: { productId, rating: input.rating },
  });
  return created;
}

/** Rating summary over approved reviews (FR-REV-5). */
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

/* ------------------------------ moderation ----------------------------- */

export interface PendingReview extends Review {
  productName: string;
  authorName: string | null;
}

export async function listPendingReviews(): Promise<PendingReview[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db.review.findMany({
    where: { status: "pending" },
    orderBy: { createdAt: "asc" },
    take: 200,
    include: {
      product: { select: { name: true } },
      user: { select: { name: true } },
    },
  });
  return rows.map((row) => ({
    ...row,
    productName: row.product.name,
    authorName: row.user?.name ?? null,
  }));
}

export async function countPendingReviews(): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  return db.review.count({ where: { status: "pending" } });
}

export async function moderateReview(
  actorId: string,
  reviewId: string,
  decision: "approved" | "rejected",
): Promise<void> {
  const db = requireDb();
  const review = await db.review.findUnique({ where: { id: reviewId } });
  if (!review) throw new AuthError("VALIDATION", "Review not found.");
  await db.review.update({ where: { id: reviewId }, data: { status: decision } });
  await logAudit({
    actorId,
    action: `review.${decision}`,
    entity: "review",
    entityId: reviewId,
    oldValue: { status: review.status },
    newValue: { status: decision },
  });
}

/** Products from one delivered order, for the account review prompt. */
export async function deliveredProductsForOrder(
  userId: string,
  orderId: string,
): Promise<Array<{ productId: string; slug: string; name: string }>> {
  const db = getDb();
  if (!db) return [];
  const order = await db.order.findFirst({
    where: { id: orderId, userId, status: "delivered" },
    include: {
      items: {
        include: {
          variant: { include: { product: { select: { id: true, slug: true, name: true } } } },
        },
      },
    },
  });
  if (!order) return [];
  const seen = new Map<string, { productId: string; slug: string; name: string }>();
  for (const item of order.items) {
    const product = item.variant?.product;
    if (product && !seen.has(product.id)) {
      seen.set(product.id, {
        productId: product.id,
        slug: product.slug,
        name: product.name,
      });
    }
  }
  return [...seen.values()];
}
