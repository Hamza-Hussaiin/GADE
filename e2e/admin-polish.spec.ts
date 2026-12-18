import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

/**
 * Admin polish (owner request, 2026-12-19): the audit log reads in
 * plain words with no raw JSON, the delete confirm is a proper
 * panel that Escape cancels, and admin pages do not overflow on a
 * phone.
 */

const ADMIN_EMAIL = "admin@gade.test";
const ADMIN_PASSWORD = process.env.QA_ADMIN_PASSWORD ?? "AdminPass123!";

async function loginAsAdmin(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.locator("input[type=email]").first().fill(ADMIN_EMAIL);
  await page.locator("input[type=password]").first().fill(ADMIN_PASSWORD);
  await page.locator("form button[type=submit]").first().click();
  await expect(page).toHaveURL(/\/admin/);
}

test("audit log shows readable changes, never raw JSON", async ({ page }) => {
  const prisma = new PrismaClient();
  try {
    const admin = await prisma.user.findUnique({
      where: { email: ADMIN_EMAIL },
      select: { id: true },
    });
    expect(admin).not.toBeNull();
    const order = await prisma.order.findFirst({
      orderBy: { internalNumber: "asc" },
      select: { id: true, publicId: true, internalNumber: true },
    });
    await prisma.auditLog.create({
      data: {
        actorId: admin!.id,
        action: "order.transition",
        entity: "order",
        entityId: order?.id ?? null,
        oldValue: { status: "pending" },
        newValue: { status: "canceled" },
      },
    });

    await loginAsAdmin(page);
    await page.goto("/admin/audit");
    const bodyText = await page.locator("main").innerText();
    expect(bodyText).toContain("Order status changed");
    expect(bodyText).toContain("Status: Pending → Canceled");
    expect(bodyText).not.toContain('{"status"');
    expect(bodyText).not.toContain("Old: {");
    if (order) {
      const expected =
        order.publicId ??
        `GADE-${String(order.internalNumber).padStart(6, "0")}`;
      expect(bodyText).toContain(expected);
    }
  } finally {
    await prisma.$disconnect();
  }
});

test("delete confirm panel opens, focuses Cancel, Escape cancels", async ({
  page,
}) => {
  await loginAsAdmin(page);
  await page.goto("/admin/customers");
  const deleteButton = page
    .getByRole("button", { name: "Delete account" })
    .first();
  test.skip(
    (await deleteButton.count()) === 0,
    "No customer accounts to delete in this seed",
  );
  await deleteButton.click();
  const panel = page.getByRole("alertdialog");
  await expect(panel).toBeVisible();
  await expect(panel.getByText("Delete this account?")).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Confirm delete" }),
  ).toBeVisible();
  await expect(panel.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
});

test("admin pages do not overflow sideways on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAsAdmin(page);
  for (const path of [
    "/admin",
    "/admin/orders",
    "/admin/products",
    "/admin/inventory",
    "/admin/audit",
    "/admin/staff",
    "/admin/customers",
    "/admin/shipping",
    "/admin/reviews",
  ]) {
    await page.goto(path);
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow, `${path} overflow`).toBeLessThanOrEqual(0);
  }
});
