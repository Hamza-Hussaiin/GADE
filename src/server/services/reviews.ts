import type { Review, Role } from "@prisma/client";
import { getDb } from "@/server/db";
import { AuthError } from "@/server/auth/permissions";
import { logAudit } from "@/server/auth/audit";
import { saveCustomerPhoto, validateCustomerPhoto } from "@/server/photos";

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
  return db.review.findFirst({
    where: { userId, productId },
    orderBy: { createdAt: "asc" },
  });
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
  options: { removePhotos?: boolean } = {},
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
    select: { id: true, isActive: true },
  });
  // A product that is not on the storefront cannot collect reviews
  // through a crafted submission either.
  if (!product || !product.isActive) {
    throw new AuthError("VALIDATION", "This product could not be found.");
  }

  // Validate every photo before storing any of them, so a refused
  // submission never leaves orphaned files behind.
  for (const file of photoFiles) {
    await validateCustomerPhoto(file);
  }
  const photoUrls: string[] = [];
  for (const file of photoFiles) {
    photoUrls.push(await saveCustomerPhoto(file, "reviews"));
  }

  // One review per customer per product, even under rapid repeat
  // submits: the advisory lock serialises submissions for the same
  // customer and product inside the transaction, so the second
  // submit edits the row the first one created instead of adding a
  // duplicate (there is no unique constraint to fall back on).
  const { review, created } = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${actor.id}:${productId}`}))`;
    const existing = await tx.review.findFirst({
      where: { userId: actor.id, productId },
      orderBy: { createdAt: "asc" },
    });
    if (existing) {
      const updated = await tx.review.update({
        where: { id: existing.id },
        data: {
          rating: input.rating,
          body: input.body.trim(),
          photoUrls:
            photoUrls.length > 0
              ? photoUrls
              : options.removePhotos
                ? []
                : existing.photoUrls,
          photoUrl: null,
          status: "approved",
        },
      });
      return { review: updated, created: false };
    }
    const inserted = await tx.review.create({
      data: {
        productId,
        userId: actor.id,
        rating: input.rating,
        body: input.body.trim(),
        photoUrls,
        status: "approved",
      },
    });
    return { review: inserted, created: true };
  });

  await logAudit({
    actorId: actor.id,
    action: created ? "review.create" : "review.update",
    entity: "review",
    entityId: review.id,
    newValue: { productId, rating: input.rating },
  });
  return review;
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

/**
 * Rating summary over ALL published reviews for a product, computed
 * in the database. The product page renders only the latest reviews,
 * so the average and count must not be derived from that capped
 * list. Returns null without a database (sample preview mode),
 * where the caller summarises the sample list instead.
 */
export async function getRatingSummary(
  productId: string,
): Promise<RatingSummary | null> {
  const db = getDb();
  if (!db) return null;
  const groups = await db.review.groupBy({
    by: ["rating"],
    where: { productId, status: "approved" },
    _count: { _all: true },
  });
  const distribution: RatingSummary["distribution"] = [0, 0, 0, 0, 0];
  let count = 0;
  let sum = 0;
  for (const group of groups) {
    if (group.rating < 1 || group.rating > 5) continue;
    distribution[5 - group.rating] = group._count._all;
    count += group._count._all;
    sum += group.rating * group._count._all;
  }
  return { count, average: count ? sum / count : 0, distribution };
}

/** Published review average and count for one product card. */
export interface CardRating {
  count: number;
  average: number;
}

/**
 * Published review averages for a whole listing of products in ONE
 * aggregate query (owner request 2026-12-18: average stars and the
 * review count on shop cards). Only products with at least one
 * published review appear in the map, so a card with no entry renders
 * exactly as before, with no rating row at all. Hidden and waiting
 * reviews never count, matching the product page average.
 */
export async function getCardRatings(
  productIds: string[],
): Promise<Map<string, CardRating>> {
  const ratings = new Map<string, CardRating>();
  const db = getDb();
  if (!db || productIds.length === 0) return ratings;
  const groups = await db.review.groupBy({
    by: ["productId", "rating"],
    where: { productId: { in: productIds }, status: "approved" },
    _count: { _all: true },
  });
  const totals = new Map<string, { count: number; sum: number }>();
  for (const group of groups) {
    if (group.rating < 1 || group.rating > 5) continue;
    const total = totals.get(group.productId) ?? { count: 0, sum: 0 };
    total.count += group._count._all;
    total.sum += group.rating * group._count._all;
    totals.set(group.productId, total);
  }
  for (const [productId, total] of totals) {
    if (total.count > 0) {
      ratings.set(productId, {
        count: total.count,
        average: total.sum / total.count,
      });
    }
  }
  return ratings;
}

/* ----------------------------- admin manage ---------------------------- */

export interface AdminReview extends Review {
  productName: string;
  productSlug: string;
  authorName: string | null;
}

export const ADMIN_REVIEWS_PER_PAGE = 50;

export interface AdminReviewPage {
  reviews: AdminReview[];
  total: number;
  waiting: number;
  page: number;
  pageCount: number;
}

/**
 * One page of the admin manage list, newest first, with the total
 * and waiting counts taken from the whole table. Every review stays
 * reachable for moderation however many accumulate, and the waiting
 * banner cannot miss an old review buried under newer ones.
 */
export async function listReviewsForAdmin(
  page = 1,
): Promise<AdminReviewPage> {
  const db = getDb();
  if (!db) return { reviews: [], total: 0, waiting: 0, page: 1, pageCount: 1 };
  const [total, waiting] = await Promise.all([
    db.review.count(),
    db.review.count({ where: { status: "pending" } }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / ADMIN_REVIEWS_PER_PAGE));
  const safePage = Math.min(Math.max(1, Math.floor(page) || 1), pageCount);
  const rows = await db.review.findMany({
    orderBy: { createdAt: "desc" },
    skip: (safePage - 1) * ADMIN_REVIEWS_PER_PAGE,
    take: ADMIN_REVIEWS_PER_PAGE,
    include: {
      product: { select: { name: true, slug: true } },
      user: { select: { name: true } },
    },
  });
  return {
    reviews: rows.map((row) => ({
      ...row,
      productName: row.product.name,
      productSlug: row.product.slug,
      authorName: row.user?.name ?? null,
    })),
    total,
    waiting,
    page: safePage,
    pageCount,
  };
}

/** One review for the admin delete confirmation, wherever it sits. */
export async function getReviewForAdmin(
  reviewId: string,
): Promise<AdminReview | null> {
  const db = getDb();
  if (!db) return null;
  const row = await db.review.findUnique({
    where: { id: reviewId },
    include: {
      product: { select: { name: true, slug: true } },
      user: { select: { name: true } },
    },
  });
  if (!row) return null;
  return {
    ...row,
    productName: row.product.name,
    productSlug: row.product.slug,
    authorName: row.user?.name ?? null,
  };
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
