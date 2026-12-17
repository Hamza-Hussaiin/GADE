import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import { getApprovedReviews } from "@/server/services/catalog";
import {
  deleteReview,
  getCardRatings,
  getOwnReview,
  getRatingSummary,
  listReviewsForAdmin,
  setReviewVisibility,
  submitReview,
  summarizeRatings,
} from "@/server/services/reviews";

/**
 * Open reviews slice (owner decision 2026-12-15).
 *
 * Any signed-in customer may review any product, no purchase needed,
 * and the review publishes immediately. One review per customer per
 * product, edited in place on resubmit. Staff and super admin
 * accounts cannot review. Admin hides, unhides or deletes; hidden
 * reviews never reach the storefront list or the average. There is
 * no verified purchase badge (owner declined it): reviews carry no
 * order lookup at all.
 */

function db() {
  const client = getDb();
  if (!client) throw new Error("Integration database is not configured.");
  return client;
}

let adminId: string;
let staffId: string;
let productId: string;

async function makeCustomer(name: string) {
  const user = await db().user.create({
    data: {
      email: `reviews-${randomUUID()}@gade.test`,
      name,
      passwordHash: "not-a-real-hash",
      role: "customer",
    },
  });
  return { id: user.id, role: user.role };
}

beforeAll(async () => {
  const client = db();
  const admin = await client.user.findUnique({
    where: { email: "admin@gade.test" },
  });
  if (!admin) throw new Error("Seed did not create the Super Admin.");
  adminId = admin.id;

  const staff = await client.user.create({
    data: {
      email: `reviews-staff-${randomUUID()}@gade.test`,
      name: "Reviews Staff",
      passwordHash: "not-a-real-hash",
      role: "staff",
      permissions: { "reviews.moderate": true },
    },
  });
  staffId = staff.id;

  // A dedicated product so rating averages are exact.
  const category = await client.category.create({
    data: {
      name: "Reviews Test Category",
      slug: `reviews-test-${randomUUID()}`,
    },
  });
  const product = await client.product.create({
    data: {
      name: "Reviews Test Product",
      slug: `reviews-test-product-${randomUUID()}`,
      description: "Fixture product for the open reviews suite.",
      categoryId: category.id,
      isActive: true,
    },
  });
  productId = product.id;
});

describe("open reviews", () => {
  it("lets a customer with no orders review, published immediately", async () => {
    const customer = await makeCustomer("No Orders Customer");
    const review = await submitReview(
      customer,
      productId,
      { rating: 5, body: "Loved it, would buy again." },
      [],
    );
    expect(review.status).toBe("approved");

    const visible = await getApprovedReviews(productId);
    expect(visible.some((row) => row.id === review.id)).toBe(true);
  });

  it("edits in place on resubmit instead of duplicating", async () => {
    const customer = await makeCustomer("Editing Customer");
    const first = await submitReview(
      customer,
      productId,
      { rating: 3, body: "It was fine." },
      [],
    );
    const second = await submitReview(
      customer,
      productId,
      { rating: 4, body: "Better after a week of use." },
      [],
    );
    expect(second.id).toBe(first.id);
    expect(second.rating).toBe(4);
    expect(second.body).toBe("Better after a week of use.");
    expect(second.status).toBe("approved");

    const rows = await db().review.findMany({
      where: { userId: customer.id, productId },
    });
    expect(rows).toHaveLength(1);
  });

  it("refuses staff and super admin accounts", async () => {
    await expect(
      submitReview({ id: staffId, role: "staff" }, productId, { rating: 5, body: "Staff words." }, []),
    ).rejects.toThrow(/customer accounts/);
    await expect(
      submitReview({ id: adminId, role: "super_admin" }, productId, { rating: 5, body: "Admin words." }, []),
    ).rejects.toThrow(/customer accounts/);
  });

  it("refuses an unknown product and an invalid rating", async () => {
    const customer = await makeCustomer("Validation Customer");
    await expect(
      submitReview(customer, "no-such-product", { rating: 5, body: "Words." }, []),
    ).rejects.toThrow(/could not be found/);
    await expect(
      submitReview(customer, productId, { rating: 6, body: "Words." }, []),
    ).rejects.toThrow(/between 1 and 5/);
  });

  it("hide removes the review from the storefront and the average, unhide restores it", async () => {
    const five = await makeCustomer("Five Star Customer");
    const one = await makeCustomer("One Star Customer");
    await submitReview(five, productId, { rating: 5, body: "Superb." }, []);
    const low = await submitReview(one, productId, { rating: 1, body: "Not for me." }, []);

    const before = await getApprovedReviews(productId);
    const beforeSummary = summarizeRatings(before.map((row) => row.rating));
    expect(before.some((row) => row.id === low.id)).toBe(true);

    await setReviewVisibility(adminId, low.id, false);
    const hidden = await getApprovedReviews(productId);
    expect(hidden.some((row) => row.id === low.id)).toBe(false);
    const hiddenSummary = summarizeRatings(hidden.map((row) => row.rating));
    expect(hiddenSummary.count).toBe(beforeSummary.count - 1);
    expect(hiddenSummary.average).toBeGreaterThan(beforeSummary.average);

    // The author still sees their own review record.
    const own = await getOwnReview(one.id, productId);
    expect(own?.status).toBe("rejected");

    await setReviewVisibility(adminId, low.id, true);
    const restored = await getApprovedReviews(productId);
    expect(restored.some((row) => row.id === low.id)).toBe(true);
    expect(summarizeRatings(restored.map((row) => row.rating)).count).toBe(
      beforeSummary.count,
    );
  });

  it("admin delete removes the review for good", async () => {
    const customer = await makeCustomer("Deleted Review Customer");
    const review = await submitReview(
      customer,
      productId,
      { rating: 2, body: "Spam words." },
      [],
    );
    await deleteReview(adminId, review.id);
    expect(await getOwnReview(customer.id, productId)).toBeNull();
    const visible = await getApprovedReviews(productId);
    expect(visible.some((row) => row.id === review.id)).toBe(false);
    const adminList = await listReviewsForAdmin();
    expect(adminList.reviews.some((row) => row.id === review.id)).toBe(false);
  });

  it("a legacy pending review stays hidden until published, and an author edit publishes it", async () => {
    const customer = await makeCustomer("Legacy Customer");
    const legacy = await db().review.create({
      data: {
        productId,
        userId: customer.id,
        rating: 4,
        body: "Written before the change.",
        status: "pending",
      },
    });
    const before = await getApprovedReviews(productId);
    expect(before.some((row) => row.id === legacy.id)).toBe(false);

    const edited = await submitReview(
      customer,
      productId,
      { rating: 5, body: "Updated words." },
      [],
    );
    expect(edited.id).toBe(legacy.id);
    expect(edited.status).toBe("approved");
    const after = await getApprovedReviews(productId);
    expect(after.some((row) => row.id === legacy.id)).toBe(true);
  });

  it("refuses a review for a product that is not on the storefront", async () => {
    const customer = await makeCustomer("Hidden Product Customer");
    const category = await db().category.create({
      data: { name: "Hidden Reviews Category", slug: `hidden-reviews-${randomUUID()}` },
    });
    const hidden = await db().product.create({
      data: {
        name: "Hidden Reviews Product",
        slug: `hidden-reviews-product-${randomUUID()}`,
        description: "Inactive fixture.",
        categoryId: category.id,
        isActive: false,
      },
    });
    await expect(
      submitReview(customer, hidden.id, { rating: 5, body: "Words." }, []),
    ).rejects.toThrow(/could not be found/);
    expect(
      await db().review.count({ where: { productId: hidden.id } }),
    ).toBe(0);
  });

  it("rapid repeat submits still leave exactly one review", async () => {
    const customer = await makeCustomer("Rapid Customer");
    await Promise.all([
      submitReview(customer, productId, { rating: 5, body: "First tap." }, []),
      submitReview(customer, productId, { rating: 4, body: "Second tap." }, []),
      submitReview(customer, productId, { rating: 3, body: "Third tap." }, []),
      submitReview(customer, productId, { rating: 2, body: "Fourth tap." }, []),
    ]);
    const rows = await db().review.findMany({
      where: { userId: customer.id, productId },
    });
    expect(rows).toHaveLength(1);
  });

  it("removing photos on edit clears them, keeping is the default", async () => {
    const customer = await makeCustomer("Photo Removal Customer");
    const seeded = await db().review.create({
      data: {
        productId,
        userId: customer.id,
        rating: 5,
        body: "With photos.",
        photoUrls: ["/reviews/example-one.jpg", "/reviews/example-two.jpg"],
        status: "approved",
      },
    });
    const kept = await submitReview(
      customer,
      productId,
      { rating: 5, body: "Text only edit." },
      [],
    );
    expect(kept.id).toBe(seeded.id);
    expect(kept.photoUrls).toHaveLength(2);

    const removed = await submitReview(
      customer,
      productId,
      { rating: 5, body: "Photos removed." },
      [],
      { removePhotos: true },
    );
    expect(removed.photoUrls).toEqual([]);
  });

  it("a bad photo late in the set refuses the whole submission", async () => {
    const customer = await makeCustomer("Bad Photo Customer");
    // Minimal JPEG magic bytes pass the sniff; plain text does not.
    const good = new File(
      [new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9])],
      "good.jpg",
      { type: "image/jpeg" },
    );
    const bad = new File(["not an image"], "bad.jpg", { type: "image/jpeg" });
    await expect(
      submitReview(customer, productId, { rating: 5, body: "Words." }, [good, bad]),
    ).rejects.toThrow(/not a PNG, JPEG or WebP/);
    expect(await getOwnReview(customer.id, productId)).toBeNull();
  });

  it("the rating summary covers every published review beyond the display cap", async () => {
    const category = await db().category.create({
      data: { name: "Summary Category", slug: `summary-${randomUUID()}` },
    });
    const product = await db().product.create({
      data: {
        name: "Summary Product",
        slug: `summary-product-${randomUUID()}`,
        description: "Summary fixture.",
        categoryId: category.id,
        isActive: true,
      },
    });
    // 55 published reviews: 30 five star, 25 one star, plus hidden
    // and waiting rows that must not count.
    for (let i = 0; i < 55; i += 1) {
      const author = await makeCustomer(`Summary Author ${i}`);
      await db().review.create({
        data: {
          productId: product.id,
          userId: author.id,
          rating: i < 30 ? 5 : 1,
          body: "Summary words.",
          status: "approved",
        },
      });
    }
    const hiddenAuthor = await makeCustomer("Summary Hidden Author");
    await db().review.create({
      data: { productId: product.id, userId: hiddenAuthor.id, rating: 1, body: "Hidden.", status: "rejected" },
    });

    const displayed = await getApprovedReviews(product.id);
    expect(displayed).toHaveLength(50);

    const summary = await getRatingSummary(product.id);
    expect(summary?.count).toBe(55);
    expect(summary?.average).toBeCloseTo((30 * 5 + 25 * 1) / 55, 10);
    expect(summary?.distribution).toEqual([30, 0, 0, 0, 25]);
  });

  it("card ratings aggregate published reviews per product in one map", async () => {
    const category = await db().category.create({
      data: { name: "Card Ratings Category", slug: `card-${randomUUID()}` },
    });
    const makeProduct = async (name: string) =>
      db().product.create({
        data: {
          name,
          slug: `card-${randomUUID()}`,
          description: "Card rating fixture.",
          categoryId: category.id,
          isActive: true,
        },
      });
    const unrated = await makeProduct("Card Unrated");
    const single = await makeProduct("Card Single");
    const fractional = await makeProduct("Card Fractional");
    const hiddenOnly = await makeProduct("Card Hidden Only");

    const addReview = async (
      productId: string,
      rating: number,
      status: "approved" | "rejected" | "pending",
    ) => {
      const author = await makeCustomer("Card Author");
      await db().review.create({
        data: { productId, userId: author.id, rating, body: "Words.", status },
      });
    };

    await addReview(single.id, 5, "approved");
    // 5 + 4 + 4 + 5 = 18 / 4 = 4.5 exactly.
    for (const rating of [5, 4, 4, 5]) {
      await addReview(fractional.id, rating, "approved");
    }
    await addReview(fractional.id, 1, "rejected");
    await addReview(fractional.id, 1, "pending");
    await addReview(hiddenOnly.id, 5, "rejected");

    const ratings = await getCardRatings([
      unrated.id,
      single.id,
      fractional.id,
      hiddenOnly.id,
    ]);
    // No published reviews means no entry, so the card shows nothing.
    expect(ratings.has(unrated.id)).toBe(false);
    expect(ratings.has(hiddenOnly.id)).toBe(false);
    expect(ratings.get(single.id)).toEqual({ count: 1, average: 5 });
    expect(ratings.get(fractional.id)).toEqual({ count: 4, average: 4.5 });

    // The card average matches the product page summary exactly.
    const summary = await getRatingSummary(fractional.id);
    expect(ratings.get(fractional.id)?.average).toBe(summary?.average);
    expect(ratings.get(fractional.id)?.count).toBe(summary?.count);

    expect((await getCardRatings([])).size).toBe(0);
  });

  it("the admin list paginates and counts waiting reviews across all pages", async () => {
    const first = await listReviewsForAdmin(1);
    expect(first.reviews.length).toBeLessThanOrEqual(50);
    expect(first.total).toBeGreaterThanOrEqual(first.reviews.length);
    expect(first.pageCount).toBe(Math.max(1, Math.ceil(first.total / 50)));
    const waitingInDb = await db().review.count({ where: { status: "pending" } });
    expect(first.waiting).toBe(waitingInDb);
    if (first.pageCount > 1) {
      const second = await listReviewsForAdmin(2);
      expect(second.page).toBe(2);
      const firstIds = new Set(first.reviews.map((row) => row.id));
      expect(second.reviews.some((row) => firstIds.has(row.id))).toBe(false);
    }
    const clamped = await listReviewsForAdmin(9999);
    expect(clamped.page).toBe(clamped.pageCount);
  });
});
