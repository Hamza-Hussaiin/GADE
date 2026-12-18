import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { hash } from "@node-rs/argon2";

/**
 * Order status safety slice (owner decision 2026-12-08).
 *
 * UI half of the slice: the first click on a status button opens a
 * confirm panel and applies nothing; only Confirm moves the order.
 * A step back is offered separately, marked as an internal
 * correction that sends no email (the no-email half is proved at
 * the service level in tests/integration/status-safety.itest.ts,
 * because the production build compiles the mailer log lines away).
 *
 * Runs against a fresh seed: the customer order is placed through
 * the real checkout, then staff and admin drive the admin page.
 * The QA server must be running with DATABASE_URL set (the same
 * database this spec reads through Prisma).
 */

const ADMIN_EMAIL = "admin@gade.test";
const ADMIN_PASSWORD = process.env.QA_ADMIN_PASSWORD ?? "qa-admin-password-123";

const prisma = new PrismaClient();

const staffProcessEmail = `safety-process-${Date.now()}@gade.test`;
const staffViewEmail = `safety-view-${Date.now()}@gade.test`;
const STAFF_PASSWORD = "Safety-Staff-123";

/**
 * Playwright re-imports this file per test, so module-level state
 * set by one test is not visible to the next. Staff tests look the
 * order placed by the admin test up through the database instead.
 */
async function latestSafetyOrder() {
  const order = await prisma.order.findFirst({
    where: { customerEmail: { startsWith: "safety-customer-" } },
    orderBy: { createdAt: "desc" },
    select: { id: true, internalNumber: true, publicId: true },
  });
  if (!order) throw new Error("no safety order found in the QA database");
  return order;
}

function orderLabel(order: {
  internalNumber: number;
  publicId: string | null;
}) {
  return (
    order.publicId ??
    `GADE-${String(order.internalNumber).padStart(6, "0")}`
  );
}

test.beforeAll(async () => {
  const passwordHash = await hash(STAFF_PASSWORD);
  await prisma.user.create({
    data: {
      email: staffProcessEmail,
      name: "Safety Process Staff",
      passwordHash,
      role: "staff",
      status: "active",
      permissions: { "orders.view": true, "orders.process": true },
    },
  });
  await prisma.user.create({
    data: {
      email: staffViewEmail,
      name: "Safety View Staff",
      passwordHash,
      role: "staff",
      status: "active",
      permissions: { "orders.view": true, "orders.process": false },
    },
  });
});

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

async function signOut(page: Page) {
  await page.context().clearCookies();
}

test("confirm step blocks the move until Confirm, then a step back corrects it", async ({ page }) => {
  const suffix = Date.now().toString().slice(-6);
  const customerEmail = `safety-customer-${suffix}@gade.test`;

  // Place a COD order through the real checkout as a new customer.
  // Restock first: repeated runs of this spec buy the same variant,
  // so without this the first product eventually sells out and the
  // Add to cart button stays disabled.
  await prisma.productVariant.updateMany({ data: { stock: 10 } });

  await page.goto("/signup");
  await page.locator('input[name="name"]').fill("Safety Customer");
  await page.locator('input[name="email"]').fill(customerEmail);
  await page.locator('input[name="mobile"]').fill("03001234567");
  await page.locator('input[name="password"]').fill("Safety-Customer-123");
  await page.getByRole("button", { name: /create account|sign up/i }).click();
  await expect(page).not.toHaveURL(/\/signup/);

  await page.goto("/?preview=live");
  await page.goto("/shop");
  await page.locator('a[href^="/shop/"]').first().click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByText(/added to your cart/i)).toBeVisible();
  await page.goto("/cart");
  await page.getByRole("link", { name: /checkout/i }).click();
  await page.locator("#co-name").fill("Safety Customer");
  await page.locator("#co-mobile").fill("03001234567");
  await page.locator("#co-line").fill("1 Test Street");
  await page.locator("#co-city").fill("Lahore");
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/\/checkout\/confirmation\/GADE-[A-HJ-KM-NP-Z2-9]{6}$/);
  const publicId = page.url().split("/").pop() ?? "";
  expect(publicId).toMatch(/^GADE-[A-HJ-KM-NP-Z2-9]{6}$/);
  expect(
    publicId.slice("GADE-".length).replace(/[^A-Z]/g, "").length,
  ).toBeGreaterThanOrEqual(3);

  // Admin: first click must NOT move the order.
  await signOut(page);
  await signIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await page.goto("/admin/orders");
  await page.getByRole("link", { name: publicId }).first().click();
  await expect(page.getByRole("heading", { name: publicId })).toBeVisible();
  await expect(page.getByText(/Cash on Delivery · Unpaid/)).toBeVisible();

  await page.getByRole("button", { name: "Confirmed", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm status change" })).toBeVisible();
  await expect(page.getByText("The customer will be emailed about this change.")).toBeVisible();
  // Still pending: the first click applied nothing.
  await expect(page.getByText(/Cash on Delivery · Unpaid/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm status change" })).toHaveCount(0);
  await expect(page.getByText(/Cash on Delivery · Unpaid/)).toBeVisible();

  // Confirm applies the move.
  await page.getByRole("button", { name: "Confirmed", exact: true }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText(/Cash on Delivery · Unpaid/)).toBeVisible();

  // Step back is offered, marked as an internal correction.
  await expect(page.getByRole("button", { name: "Step back to Pending" })).toBeVisible();
  await page.getByRole("button", { name: "Step back to Pending" }).click();
  await expect(page.getByRole("dialog", { name: "Confirm status change" })).toBeVisible();
  await expect(page.getByText("The customer will not be emailed.")).toBeVisible();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText(/Cash on Delivery · Unpaid/)).toBeVisible();
  await expect(page.getByText(/Correction: stepped back from Confirmed to Pending/)).toBeVisible();
});

test("staff without orders.process sees no actions at all", async ({ page }) => {
  const order = await latestSafetyOrder();
  await signIn(page, staffViewEmail, STAFF_PASSWORD);
  await page.goto(`/admin/orders/${order.id}`);
  await expect(page.getByRole("heading", { name: orderLabel(order) })).toBeVisible();
  // Without orders.process the staff member cannot move the order
  // (pre-existing permission gate), so there is no move panel and
  // no correction section either.
  await expect(page.getByText("Move order to")).toHaveCount(0);
  await expect(page.getByText("Correct a mistake")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Step back to/ })).toHaveCount(0);
  await expect(page.getByText("No further actions available for your permissions.")).toBeVisible();
});

test("staff with orders.process can correct a confirmed order", async ({ page }) => {
  const order = await latestSafetyOrder();
  await signIn(page, staffProcessEmail, STAFF_PASSWORD);
  await page.goto(`/admin/orders/${order.id}`);
  await expect(page.getByRole("heading", { name: orderLabel(order) })).toBeVisible();
  await page.getByRole("button", { name: "Confirmed", exact: true }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText(/Cash on Delivery · Unpaid/)).toBeVisible();
  await page.getByRole("button", { name: "Step back to Pending" }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText(/Cash on Delivery · Unpaid/)).toBeVisible();
});
