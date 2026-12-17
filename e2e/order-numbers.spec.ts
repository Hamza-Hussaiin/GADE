import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

/**
 * Two order identifiers (owner request, 2026-12-18): customers see
 * only the random GADE-XXXXXX Public Order ID, admin sees that plus
 * the labelled sequential Internal Order Number, and an existing
 * GADE-000009 style order remains unchanged for the customer.
 */

const ADMIN_EMAIL = "admin@gade.test";
const ADMIN_PASSWORD = process.env.QA_ADMIN_PASSWORD ?? "AdminPass123!";
const PUBLIC_ID_PATTERN = /^GADE-[A-HJ-KM-NP-Z2-9]{6}$/;

function lettersIn(publicId: string): number {
  return publicId.slice("GADE-".length).replace(/[^A-Z]/g, "").length;
}

test("customer sees public ID only, admin sees both, legacy order is unchanged", async ({
  page,
}) => {
  const stamp = Date.now();
  const email = `order-numbers-${stamp}@gade.test`;

  await page.goto("/signup");
  await page.locator("#signup-name").fill("Order Number Customer");
  await page.locator("#signup-email").fill(email);
  await page.locator("#signup-mobile").fill("03001234567");
  await page.locator("#signup-password").fill("CustomerPass123!");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.goto("/shop");
  await page.locator('a[href^="/shop/"]').first().click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.goto("/checkout");
  await page.locator("#co-name").fill("Order Number Customer");
  await page.locator("#co-mobile").fill("03001234567");
  await page.locator("#co-line").fill("1 Test Street");
  await page.locator("#co-city").fill("Lahore");
  await page.locator("#co-province").selectOption({ label: "Punjab" });
  await page.getByRole("button", { name: "Place order" }).click();

  await expect(page).toHaveURL(
    /\/checkout\/confirmation\/GADE-[A-HJ-KM-NP-Z2-9]{6}$/,
  );
  const publicId = decodeURIComponent(
    new URL(page.url()).pathname.split("/").pop() ?? "",
  );
  expect(publicId).toMatch(PUBLIC_ID_PATTERN);
  expect(lettersIn(publicId)).toBeGreaterThanOrEqual(3);
  await expect(page.getByText(publicId, { exact: false })).toBeVisible();

  const prisma = new PrismaClient();
  try {
    const placed = await prisma.order.findUnique({
      where: { publicId },
      select: { id: true, internalNumber: true, userId: true },
    });
    expect(placed).not.toBeNull();
    const internal = String(placed!.internalNumber).padStart(6, "0");

    const confirmationText = await page.locator("body").innerText();
    expect(confirmationText).toContain(publicId);
    expect(confirmationText).not.toContain(internal);
    expect(confirmationText).not.toContain("Internal");

    await page.goto("/account/orders");
    await expect(page.getByText(publicId)).toBeVisible();
    let accountText = await page.locator("body").innerText();
    expect(accountText).not.toContain(internal);
    expect(accountText).not.toContain("Internal");

    await page.getByRole("link", { name: new RegExp(publicId) }).click();
    await expect(
      page.getByRole("heading", { name: publicId }),
    ).toBeVisible();
    accountText = await page.locator("body").innerText();
    expect(accountText).not.toContain(internal);
    expect(accountText).not.toContain("Internal");

    const legacy = await prisma.order.upsert({
      where: { internalNumber: 9 },
      update: {
        publicId: null,
        userId: placed!.userId,
        customerName: "Order Number Customer",
        customerEmail: email,
      },
      create: {
        internalNumber: 9,
        publicId: null,
        checkoutId: `legacy-order-number-${stamp}`,
        userId: placed!.userId,
        customerName: "Order Number Customer",
        customerEmail: email,
        mobile: "03001234567",
        addressLine: "1 Test Street",
        city: "Lahore",
        province: "Punjab",
        subtotalPaisa: 100_000,
        shippingPaisa: 0,
        totalPaisa: 100_000,
      },
    });

    await page.goto("/account/orders");
    await expect(page.getByText("GADE-000009")).toBeVisible();
    await expect(page.getByText(publicId)).toBeVisible();
    await page.goto(`/account/orders/${legacy.id}`);
    await expect(
      page.getByRole("heading", { name: "GADE-000009" }),
    ).toBeVisible();

    await page.context().clearCookies();
    await page.goto("/login");
    await page.locator('input[name="email"]').fill(ADMIN_EMAIL);
    await page.locator('input[name="password"]').fill(ADMIN_PASSWORD);
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/admin$/);

    await page.goto(`/admin/orders?q=${encodeURIComponent(publicId)}`);
    await expect(page.getByText(publicId)).toBeVisible();
    await expect(page.getByText(`Internal ${internal}`)).toBeVisible();
    await page.getByRole("link", { name: new RegExp(publicId) }).click();
    await expect(
      page.getByRole("heading", { name: publicId }),
    ).toBeVisible();
    await expect(
      page.getByText(`Internal order number ${internal}`),
    ).toBeVisible();

    await page.goto(`/admin/orders/${placed!.id}/print`);
    const slipText = await page.locator("body").innerText();
    expect(slipText).toContain(publicId);
    expect(slipText).not.toContain(internal);
    expect(slipText).not.toContain("Internal");

    await page.goto(`/admin/orders?q=${internal}`);
    await expect(page.getByText(publicId)).toBeVisible();
    await expect(page.getByText(`Internal ${internal}`)).toBeVisible();

    await page.goto("/admin/orders?q=GADE-000009");
    await expect(page.getByText("GADE-000009")).toBeVisible();
    await expect(page.getByText("Internal 000009")).toBeVisible();
    await page.getByRole("link", { name: /GADE-000009/ }).click();
    await expect(
      page.getByRole("heading", { name: "GADE-000009" }),
    ).toBeVisible();
    await expect(
      page.getByText("Internal order number 000009"),
    ).toBeVisible();
  } finally {
    await prisma.$disconnect();
  }
});
