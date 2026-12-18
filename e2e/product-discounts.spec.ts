import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

/**
 * Product discounts (owner request 2026-12-18, from his reference
 * picture): admin sets a percentage on the product, the shop card,
 * home card and product page show the black sale price with the
 * original struck through in grey and the percentage beside it, and
 * the cart, checkout and placed order all charge the sale price.
 * Removing the discount restores normal display. Fixtures are
 * created directly and removed afterwards.
 *
 * Runs against a fresh seed on the QA server (port 3101).
 */

const ADMIN_EMAIL = "admin@gade.test";
const ADMIN_PASSWORD = process.env.QA_ADMIN_PASSWORD ?? "AdminPass123!";

const prisma = new PrismaClient();
const stamp = Date.now();
const slug = `discount-hoodie-${stamp}`;
const productName = `Discount Hoodie ${stamp}`;
const customerEmail = `discount-customer-${stamp}@gade.test`;

let categoryId: string;
let productId: string;

test.beforeAll(async () => {
  const category = await prisma.category.create({
    data: { name: "Discount Category", slug: `discount-cat-${stamp}` },
  });
  categoryId = category.id;
  const product = await prisma.product.create({
    data: {
      name: productName,
      slug,
      description: "Fixture product for product discounts.",
      categoryId,
      isActive: true,
      discountPercent: 0,
      colours: ["Black"],
      variants: {
        create: {
          sku: `DISC-HOODIE-${stamp}`,
          size: "M",
          colour: "Black",
          pricePaisa: 220000,
          stock: 10,
          isActive: true,
        },
      },
    },
  });
  productId = product.id;
});

test.afterAll(async () => {
  await prisma.order.deleteMany({
    where: { customerEmail },
  });
  await prisma.product.deleteMany({ where: { id: productId } });
  await prisma.user.deleteMany({ where: { email: customerEmail } });
  await prisma.category.deleteMany({ where: { id: categoryId } });
  await prisma.$disconnect();
});

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

function card(page: Page) {
  return page.locator("li", { hasText: productName }).first();
}

test("admin discount shows sale pricing everywhere and charges the sale price", async ({
  page,
}) => {
  // Admin sets a 10 percent discount on the product.
  await signIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await page.goto(`/admin/products/${productId}`);
  await page.locator("#edit-discount").fill("10");
  await page.getByRole("button", { name: "Save product" }).first().click();
  await expect(page.getByText(/saved/i).first()).toBeVisible();
  await page.context().clearCookies();

  // Shop card: black sale price, struck original, percentage chip.
  await page.goto(`/shop?q=${encodeURIComponent("Discount Hoodie")}`);
  const shopCard = card(page);
  await expect(shopCard).toBeVisible();
  await expect(shopCard).toContainText("PKR 1,980");
  await expect(shopCard).toContainText("PKR 2,200");
  await expect(shopCard).toContainText("-10%");
  await expect(
    shopCard.locator("span.line-through", { hasText: "PKR 2,200" }),
  ).toBeVisible();

  // Home card (New arrivals) shows the same sale display.
  await page.goto("/");
  const homeCard = card(page);
  await expect(homeCard).toContainText("PKR 1,980");
  await expect(homeCard).toContainText("-10%");

  // Product page price follows the selected variant.
  await page.goto(`/shop/${slug}`);
  await expect(page.locator("main")).toContainText("PKR 1,980");
  await expect(page.locator("main")).toContainText("-10%");
  await expect(
    page.locator("span.line-through", { hasText: "PKR 2,200" }).first(),
  ).toBeVisible();

  // Customer buys it: cart and checkout charge the sale price.
  await page.goto("/signup");
  await page.locator('input[name="name"]').fill("Discount Customer");
  await page.locator('input[name="email"]').fill(customerEmail);
  await page.locator('input[name="mobile"]').fill("03001234567");
  await page.locator('input[name="password"]').fill("Discount-Customer-123");
  await page.getByRole("button", { name: /create account|sign up/i }).click();
  await expect(page).not.toHaveURL(/\/signup/);

  await page.goto(`/shop/${slug}`);
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByText(/added to your cart/i)).toBeVisible();
  await page.goto("/cart");
  await expect(page.locator("main")).toContainText("PKR 1,980");
  await expect(page.locator("main")).toContainText("-10%");
  await expect(page.getByText("Subtotal")).toBeVisible();

  await page.getByRole("link", { name: /checkout/i }).click();
  await page.locator("#co-name").fill("Discount Customer");
  await page.locator("#co-mobile").fill("03001234567");
  await page.locator("#co-line").fill("1 Test Street");
  await page.locator("#co-city").fill("Lahore");
  await expect(page.locator("main")).toContainText("PKR 1,980");
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/\/checkout\/confirmation\/GADE-[A-HJ-KM-NP-Z2-9]{6}$/);
  const orderNumber = page.url().split("/").pop() ?? "";

  // The stored order snapshots the discounted amount.
  const order = await prisma.order.findFirst({
    where: { customerEmail },
    include: { items: true },
  });
  expect(order?.subtotalPaisa).toBe(198000);
  expect(order?.items[0]?.pricePaisa).toBe(198000);

  // Admin order view shows the discounted amounts.
  await page.context().clearCookies();
  await signIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await page.goto("/admin/orders");
  await page.getByRole("link", { name: orderNumber }).first().click();
  await expect(page.locator("main")).toContainText("PKR 1,980");

  // Removing the discount restores normal display.
  await page.goto(`/admin/products/${productId}`);
  await page.locator("#edit-discount").fill("");
  await page.getByRole("button", { name: "Save product" }).first().click();
  await expect(page.getByText(/saved/i).first()).toBeVisible();
  await page.context().clearCookies();
  await page.goto(`/shop?q=${encodeURIComponent("Discount Hoodie")}`);
  const restored = card(page);
  await expect(restored).toContainText("PKR 2,200");
  await expect(restored).not.toContainText("-10%");
  await expect(restored.locator("span.line-through")).toHaveCount(0);
});

test("discounted card and product price fit phone widths without overflow", async ({
  page,
}) => {
  await prisma.product.update({
    where: { id: productId },
    data: { discountPercent: 10 },
  });
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/shop?q=${encodeURIComponent("Discount Hoodie")}`);
    await expect(card(page)).toContainText("-10%");
    let overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.goto(`/shop/${slug}`);
    await expect(page.locator("main")).toContainText("PKR 1,980");
    overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  }
  await prisma.product.update({
    where: { id: productId },
    data: { discountPercent: 0 },
  });
});
