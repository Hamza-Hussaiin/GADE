import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";

/**
 * Open reviews slice (owner decision 2026-12-15).
 *
 * Any signed-in customer may review any product, published
 * immediately, with no verified purchase badge. Guests see a sign-in
 * prompt instead of the form. Admin hides, unhides and deletes from
 * the manage list. The service rules (staff refusal, edit in place,
 * averages) are proved in tests/integration/open-reviews.itest.ts.
 *
 * Runs against a fresh seed on the QA server (port 3101) with the
 * same database this spec reads through Prisma.
 */

const ADMIN_EMAIL = "admin@gade.test";
const ADMIN_PASSWORD = "AdminPass123!";
const PRODUCT_PATH = "/shop/essential-crew-neck-tee";

const prisma = new PrismaClient();

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

test("guest sees a sign in prompt and no review form", async ({ page }) => {
  await page.goto(PRODUCT_PATH);
  const reviews = page.locator("#reviews");
  await expect(
    reviews.getByRole("link", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await expect(reviews.getByText(/Anyone with a GADE account/)).toBeVisible();
  await expect(reviews.locator('input[name="rating"]')).toHaveCount(0);
});

test("a fresh customer reviews a product they never bought, published at once", async ({
  page,
}) => {
  const stamp = Date.now();
  const email = `open-reviews-${stamp}@gade.test`;
  const body = `Open review words ${stamp}`;
  const editedBody = `Edited open review words ${stamp}`;

  await page.goto("/signup");
  await page.locator('input[name="name"]').fill("Open Reviews Customer");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="mobile"]').fill("03001234567");
  await page.locator('input[name="password"]').fill("OpenReviews123");
  await page.getByRole("button", { name: /create account|sign up/i }).click();
  await expect(page).not.toHaveURL(/\/signup/);

  await page.goto(PRODUCT_PATH);
  const reviews = page.locator("#reviews");
  await expect(
    reviews.getByRole("heading", { name: "Write a review" }),
  ).toBeVisible();
  await reviews.locator('input[name="rating"][value="5"]').check();
  await reviews.locator("#review-body").fill(body);
  await reviews.getByRole("button", { name: "Submit review" }).click();

  await expect(
    page.getByText("Thank you. Your review is now published below."),
  ).toBeVisible();
  await expect(
    reviews.locator("p").filter({ hasText: new RegExp(`^${body}$`) }),
  ).toBeVisible();
  await expect(
    reviews
      .locator("li", { hasText: body })
      .getByText("Open Reviews Customer"),
  ).toBeVisible();
  // Owner decision: no verified purchase badge, ever.
  await expect(page.getByText("Verified purchase")).toHaveCount(0);

  // Submitting again edits the same review in place.
  await expect(
    reviews.getByRole("heading", { name: "Edit your review" }),
  ).toBeVisible();
  await reviews.locator('input[name="rating"][value="4"]').check();
  await reviews.locator("#review-body").fill(editedBody);
  await reviews.getByRole("button", { name: "Update review" }).click();
  await expect(
    reviews.locator("p").filter({ hasText: new RegExp(`^${editedBody}$`) }),
  ).toBeVisible();
  await expect(
    reviews.locator("p").filter({ hasText: new RegExp(`^${body}$`) }),
  ).toHaveCount(0);
});

test("admin hides, unhides and deletes a review from the manage list", async ({
  page,
}) => {
  const stamp = Date.now();
  const body = `Manage list review words ${stamp}`;
  const product = await prisma.product.findUnique({
    where: { slug: "essential-crew-neck-tee" },
    select: { id: true },
  });
  if (!product) throw new Error("seeded product missing in QA database");
  const author = await prisma.user.create({
    data: {
      email: `open-reviews-author-${stamp}@gade.test`,
      name: "Manage List Author",
      passwordHash: "not-a-real-hash",
      role: "customer",
    },
  });
  const review = await prisma.review.create({
    data: {
      productId: product.id,
      userId: author.id,
      rating: 2,
      body,
      status: "approved",
    },
  });

  // Visible on the product page before moderation.
  await page.goto(PRODUCT_PATH);
  await expect(page.locator("#reviews").getByText(body)).toBeVisible();

  await signIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await page.goto("/admin/reviews");
  const card = page.locator("li", { hasText: body });
  await expect(card.getByText("Published")).toBeVisible();
  await card.getByRole("button", { name: "Hide from store" }).click();
  await expect(
    page.locator("li", { hasText: body }).getByText("Hidden"),
  ).toBeVisible();

  await page.goto(PRODUCT_PATH);
  await expect(page.locator("#reviews").getByText(body)).toHaveCount(0);

  await page.goto("/admin/reviews");
  await page
    .locator("li", { hasText: body })
    .getByRole("button", { name: "Unhide" })
    .click();
  await expect(
    page.locator("li", { hasText: body }).getByText("Published"),
  ).toBeVisible();
  await page.goto(PRODUCT_PATH);
  await expect(page.locator("#reviews").getByText(body)).toBeVisible();

  await page.goto("/admin/reviews");
  await page
    .locator("li", { hasText: body })
    .getByRole("link", { name: "Delete", exact: true })
    .click();
  await expect(
    page.getByRole("alertdialog", { name: "Confirm review deletion" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirm delete" }).click();
  await expect(page.locator("li", { hasText: body })).toHaveCount(0);

  const gone = await prisma.review.findUnique({ where: { id: review.id } });
  expect(gone).toBeNull();
});

test("a large phone photo is prepared in the browser and publishes", async ({
  page,
}) => {
  const stamp = Date.now();
  const email = `open-reviews-photo-${stamp}@gade.test`;
  const body = `Photo review words ${stamp}`;

  await page.goto("/signup");
  await page.locator('input[name="name"]').fill("Photo Review Customer");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="mobile"]').fill("03001234567");
  await page.locator('input[name="password"]').fill("OpenReviews123");
  await page.getByRole("button", { name: /create account|sign up/i }).click();
  await expect(page).not.toHaveURL(/\/signup/);

  // A real JPEG padded past the live host request ceiling: without
  // browser preparation this submission would die before the server
  // action ran, exactly like the product create snag.
  const jpeg = fs.readFileSync(
    path.join(process.cwd(), "public/brand/coming-soon-hero.jpg"),
  );
  const padded = Buffer.concat([jpeg, Buffer.alloc(4_600_000)]);

  await page.goto(PRODUCT_PATH);
  const reviews = page.locator("#reviews");
  await reviews.locator('input[name="rating"][value="5"]').check();
  await reviews.locator("#review-body").fill(body);
  await reviews.locator("#review-photos").setInputFiles({
    name: "phone-photo.jpg",
    mimeType: "image/jpeg",
    buffer: padded,
  });
  await reviews.getByRole("button", { name: "Submit review" }).click();

  await expect(
    page.getByText("Thank you. Your review is now published below."),
  ).toBeVisible();
  const card = reviews.locator("li", { hasText: body });
  await expect(card.locator("img")).toHaveCount(1);

  // The customer can remove the photo again from the edit form.
  await reviews.locator('input[name="removePhotos"]').check();
  await reviews.getByRole("button", { name: "Update review" }).click();
  await expect(
    page.getByText("Thank you. Your review is now published below."),
  ).toBeVisible();
  await expect(
    reviews.locator("li", { hasText: body }).locator("img"),
  ).toHaveCount(0);
});

test("a very long unbroken review does not break the admin list on a phone", async ({
  page,
}) => {
  const stamp = Date.now();
  const product = await prisma.product.findUnique({
    where: { slug: "essential-crew-neck-tee" },
    select: { id: true },
  });
  if (!product) throw new Error("seeded product missing in QA database");
  const author = await prisma.user.create({
    data: {
      email: `open-reviews-long-${stamp}@gade.test`,
      name: "Long Word Author",
      passwordHash: "not-a-real-hash",
      role: "customer",
    },
  });
  await prisma.review.create({
    data: {
      productId: product.id,
      userId: author.id,
      rating: 3,
      body: "z".repeat(1000),
      status: "approved",
    },
  });

  await page.setViewportSize({ width: 360, height: 800 });
  await signIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await page.goto("/admin/reviews");
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
});
