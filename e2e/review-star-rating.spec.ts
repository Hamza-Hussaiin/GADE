import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { hash } from "@node-rs/argon2";

/**
 * Review star rating selector (owner polish 2026-12-15).
 *
 * The plain descending radio list became five stars left to right
 * over the same radio inputs (name "rating", values 1 to 5), with a
 * live word label and hover preview. These tests drive it the way a
 * customer does: tapping stars, keyboard only, submitting with no
 * rating, and phone widths. The open reviews rules themselves are
 * proved in e2e/open-reviews.spec.ts.
 *
 * Runs against a fresh seed on the QA server (port 3101).
 */

const PRODUCT_PATH = "/shop/essential-crew-neck-tee";

const prisma = new PrismaClient();

async function signUpCustomer(page: Page, stamp: number, label: string) {
  await page.goto("/signup");
  await page.locator('input[name="name"]').fill(label);
  await page
    .locator('input[name="email"]')
    .fill(`star-rating-${stamp}@gade.test`);
  await page.locator('input[name="mobile"]').fill("03001234567");
  await page.locator('input[name="password"]').fill("StarRating123");
  await page.getByRole("button", { name: /create account|sign up/i }).click();
  await expect(page).not.toHaveURL(/\/signup/);
}

/**
 * The supporting tests create their customer directly and sign in,
 * so the whole E2E folder stays well under the signup rate limit
 * for one IP. The main journey above uses a real signup.
 */
async function createCustomerAndSignIn(
  page: Page,
  stamp: number,
  label: string,
) {
  const email = `star-rating-${stamp}@gade.test`;
  await prisma.user.create({
    data: {
      email,
      name: label,
      passwordHash: await hash("StarRating123"),
      role: "customer",
      emailVerifiedAt: new Date(),
    },
  });
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill("StarRating123");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

function starLabel(page: Page, value: number) {
  return page
    .locator("#reviews")
    .locator(`label:has(input[name="rating"][value="${value}"])`);
}

async function filledFormStars(page: Page) {
  return page
    .locator("#reviews fieldset")
    .locator('svg[fill="currentColor"]')
    .count();
}

test("tapping stars fills them, names the rating, publishes and edits", async ({
  page,
}) => {
  const stamp = Date.now();
  const body = `Star selector words ${stamp}`;
  await signUpCustomer(page, stamp, "Star Selector Customer");

  await page.goto(PRODUCT_PATH);
  const reviews = page.locator("#reviews");
  await expect(
    reviews.getByRole("heading", { name: "Write a review" }),
  ).toBeVisible();
  await expect(reviews.getByText("Select a rating")).toBeVisible();
  expect(await filledFormStars(page)).toBe(0);

  // Tap the fourth star: four filled, the word follows.
  await starLabel(page, 4).click();
  await expect(
    reviews.locator('input[name="rating"][value="4"]'),
  ).toBeChecked();
  await expect(reviews.getByText("Very good", { exact: true })).toBeVisible();
  expect(await filledFormStars(page)).toBe(4);

  // Hovering previews a lower rating, leaving restores the choice.
  await starLabel(page, 2).hover();
  await expect(reviews.getByText("Fair", { exact: true })).toBeVisible();
  expect(await filledFormStars(page)).toBe(2);
  await reviews.getByRole("heading", { name: "Write a review" }).hover();
  await expect(reviews.getByText("Very good", { exact: true })).toBeVisible();
  expect(await filledFormStars(page)).toBe(4);

  await reviews.locator("#review-body").fill(body);
  await reviews.getByRole("button", { name: "Submit review" }).click();
  await expect(
    page.getByText("Thank you. Your review is now published below."),
  ).toBeVisible();
  const card = reviews.locator("li", { hasText: body });
  await expect(card.getByLabel("Rated 4 out of 5")).toBeVisible();
  await expect(card.locator('svg[fill="currentColor"]')).toHaveCount(4);
  await expect(card.locator("svg")).toHaveCount(5);

  // Editing shows the saved rating filled and can raise it to five.
  await expect(
    reviews.getByRole("heading", { name: "Edit your review" }),
  ).toBeVisible();
  await expect(
    reviews.locator('input[name="rating"][value="4"]'),
  ).toBeChecked();
  await expect(reviews.getByText("Very good", { exact: true })).toBeVisible();
  expect(await filledFormStars(page)).toBe(4);

  await starLabel(page, 5).click();
  await expect(reviews.getByText("Excellent", { exact: true })).toBeVisible();
  expect(await filledFormStars(page)).toBe(5);
  await reviews.getByRole("button", { name: "Update review" }).click();
  await expect(
    page.getByText("Thank you. Your review is now published below."),
  ).toBeVisible();
  const updated = reviews.locator("li", { hasText: body });
  await expect(updated.getByLabel("Rated 5 out of 5")).toBeVisible();
  await expect(updated.locator('svg[fill="currentColor"]')).toHaveCount(5);
});

test("keyboard only selection works with tab and arrow keys", async ({
  page,
}) => {
  const stamp = Date.now();
  await createCustomerAndSignIn(page, stamp, "Keyboard Rating Customer");

  await page.goto(PRODUCT_PATH);
  const reviews = page.locator("#reviews");
  await expect(
    reviews.getByRole("heading", { name: "Write a review" }),
  ).toBeVisible();

  // Tab through the page until the rating group takes focus, the
  // way a keyboard customer reaches it.
  let focusedName = "";
  for (let i = 0; i < 80 && focusedName !== "rating"; i++) {
    await page.keyboard.press("Tab");
    focusedName = await page.evaluate(
      () => (document.activeElement as HTMLInputElement)?.name ?? "",
    );
  }
  expect(focusedName).toBe("rating");

  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(
    reviews.locator('input[name="rating"][value="4"]'),
  ).toBeChecked();
  await expect(reviews.getByText("Very good", { exact: true })).toBeVisible();
  expect(await filledFormStars(page)).toBe(4);
});

test("submitting with no rating is stopped with a clear prompt", async ({
  page,
}) => {
  const stamp = Date.now();
  const body = `No rating words ${stamp}`;
  await createCustomerAndSignIn(page, stamp, "No Rating Customer");

  await page.goto(PRODUCT_PATH);
  const reviews = page.locator("#reviews");
  await reviews.locator("#review-body").fill(body);
  await reviews.getByRole("button", { name: "Submit review" }).click();

  // Still on the form, nothing published, and the browser carries a
  // validation message for the rating group.
  await expect(
    reviews.getByRole("heading", { name: "Write a review" }),
  ).toBeVisible();
  await expect(
    page.getByText("Thank you. Your review is now published below."),
  ).toHaveCount(0);
  const validationMessage = await reviews
    .locator('input[name="rating"][value="1"]')
    .evaluate((el) => (el as HTMLInputElement).validationMessage);
  expect(validationMessage.length).toBeGreaterThan(0);

  // Choosing a star lets the same form through.
  await starLabel(page, 5).click();
  await reviews.getByRole("button", { name: "Submit review" }).click();
  await expect(
    page.getByText("Thank you. Your review is now published below."),
  ).toBeVisible();
  await expect(
    reviews.locator("li", { hasText: body }).getByLabel("Rated 5 out of 5"),
  ).toBeVisible();
});

test("the selector fits phone widths with no sideways overflow", async ({
  page,
}) => {
  const stamp = Date.now();
  await createCustomerAndSignIn(page, stamp, "Phone Rating Customer");

  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(PRODUCT_PATH);
    const reviews = page.locator("#reviews");
    await expect(
      reviews.getByRole("heading", { name: "Write a review" }),
    ).toBeVisible();
    await starLabel(page, 3).click();
    await expect(reviews.getByText("Good", { exact: true })).toBeVisible();
    expect(await filledFormStars(page)).toBe(3);
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  }
});
