import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

/**
 * Shop card average ratings (owner request 2026-12-18).
 *
 * A product with published reviews shows black stars with the count
 * in brackets below the price on its shop card, fractional average
 * included. A product with no published reviews shows nothing extra:
 * no empty stars and no "no reviews" wording. Hidden reviews never
 * count. Fixtures are created directly and removed afterwards.
 *
 * Runs against a fresh seed on the QA server (port 3101).
 */

const prisma = new PrismaClient();
const stamp = Date.now();
const slugPrefix = `card-rating-${stamp}`;

interface Fixture {
  id: string;
  slug: string;
  name: string;
}

let categoryId: string;
let unrated: Fixture;
let single: Fixture;
let fractional: Fixture;
let hiddenOnly: Fixture;
const authorIds: string[] = [];

async function makeProduct(label: string): Promise<Fixture> {
  const slug = `${slugPrefix}-${label}`;
  const name = `Card Rating ${label} ${stamp}`;
  const product = await prisma.product.create({
    data: {
      name,
      slug,
      description: "Fixture product for shop card ratings.",
      categoryId,
      isActive: true,
      variants: {
        create: {
          sku: `${slugPrefix}-${label}`.toUpperCase(),
          size: null,
          colour: null,
          pricePaisa: 150000,
          stock: 5,
          isActive: true,
        },
      },
    },
  });
  return { id: product.id, slug, name };
}

async function addReview(
  productId: string,
  rating: number,
  status: "approved" | "rejected" | "pending",
) {
  const author = await prisma.user.create({
    data: {
      email: `card-rating-${stamp}-${authorIds.length}@gade.test`,
      name: "Card Rating Author",
      passwordHash: "not-a-real-hash",
      role: "customer",
    },
  });
  authorIds.push(author.id);
  await prisma.review.create({
    data: { productId, userId: author.id, rating, body: "Words.", status },
  });
}

test.beforeAll(async () => {
  const category = await prisma.category.create({
    data: { name: "Card Rating Category", slug: slugPrefix },
  });
  categoryId = category.id;
  unrated = await makeProduct("unrated");
  single = await makeProduct("single");
  fractional = await makeProduct("fractional");
  hiddenOnly = await makeProduct("hidden");

  await addReview(single.id, 5, "approved");
  for (const rating of [5, 4, 4, 5]) {
    await addReview(fractional.id, rating, "approved");
  }
  await addReview(fractional.id, 1, "rejected");
  await addReview(fractional.id, 1, "pending");
  await addReview(hiddenOnly.id, 5, "rejected");
});

test.afterAll(async () => {
  await prisma.product.deleteMany({
    where: { slug: { startsWith: slugPrefix } },
  });
  await prisma.user.deleteMany({ where: { id: { in: authorIds } } });
  await prisma.category.deleteMany({ where: { id: categoryId } });
  await prisma.$disconnect();
});

function card(page: import("@playwright/test").Page, fixture: Fixture) {
  return page.locator("li", { hasText: fixture.name }).first();
}

test("shop cards show black average stars and count only when reviewed", async ({
  page,
}) => {
  await page.goto(`/shop?q=${encodeURIComponent(`Card Rating`)}`);

  // No published reviews: no rating row, no wording, card as before.
  const unratedCard = card(page, unrated);
  await expect(unratedCard).toBeVisible();
  await expect(unratedCard.getByLabel(/Rated .* out of 5/)).toHaveCount(0);
  await expect(unratedCard).not.toContainText("No reviews");
  await expect(unratedCard).not.toContainText("Not rated");

  const hiddenCard = card(page, hiddenOnly);
  await expect(hiddenCard.getByLabel(/Rated .* out of 5/)).toHaveCount(0);

  // One five star review: five filled black stars and (1).
  const singleCard = card(page, single);
  await expect(
    singleCard.getByLabel("Rated 5.0 out of 5 from 1 review"),
  ).toBeVisible();
  await expect(singleCard).toContainText("(1)");
  await expect(
    singleCard.locator('svg[fill="currentColor"].text-black'),
  ).toHaveCount(5);

  // 4.5 average over 4 published reviews, hidden and waiting excluded:
  // four full stars plus a clipped half star, count (4).
  const fractionalCard = card(page, fractional);
  await expect(
    fractionalCard.getByLabel("Rated 4.5 out of 5 from 4 reviews"),
  ).toBeVisible();
  await expect(fractionalCard).toContainText("(4)");
  await expect(
    fractionalCard.locator('svg[fill="currentColor"].text-black'),
  ).toHaveCount(5);
  const clip = fractionalCard.locator('span[style*="50%"]');
  await expect(clip).toHaveCount(1);

  // The card average matches the product page average.
  await page.goto(`/shop/${fractional.slug}`);
  await expect(page.locator("#reviews")).toContainText("4.5");
  await expect(page.locator("#reviews")).toContainText("4 reviews");
});

test("mixed rating cards fit phone widths without overflow", async ({
  page,
}) => {
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/shop?q=${encodeURIComponent("Card Rating")}`);
    await expect(card(page, fractional)).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  }
});
