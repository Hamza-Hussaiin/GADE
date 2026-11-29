import { expect, test } from "@playwright/test";

/**
 * Storefront smoke journeys (audit MIN-22): the pages a launch
 * cannot afford to have broken. Runs against the Coming Soon phase
 * by default; the preview cookie unlocks the storefront checks.
 */

test("home page loads and shows the GADE brand", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.ok()).toBeTruthy();
  await expect(page).toHaveTitle(/GADE/);
});

test("health endpoint reports ok", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  expect(body.status).toBe("ok");
});

test("an unknown URL gets the branded 404", async ({ page }) => {
  const response = await page.goto("/this-page-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("This page does not exist.")).toBeVisible();
});

test("shop renders products through the preview gate", async ({ page }) => {
  await page.goto("/?preview=live");
  await page.goto("/shop");
  await expect(page).toHaveTitle(/GADE/);
  // At least one product card links to a product page.
  await expect(page.locator('a[href^="/shop/"]').first()).toBeVisible();
});
