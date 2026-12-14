import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import { getApprovedReviews } from "@/server/services/catalog";
import {
  deleteReview,
  getOwnReview,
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
    expect(adminList.some((row) => row.id === review.id)).toBe(false);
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
});
