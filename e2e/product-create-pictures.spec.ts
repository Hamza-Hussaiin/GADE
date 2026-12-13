import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { readdir, readFile, unlink } from "node:fs/promises";
import path from "node:path";

/**
 * Regression test for the live product creation failure reported on
 * 2026-12-13. Several ordinary phone pictures together exceeded the
 * host request limit, the form was truncated before the action ran,
 * and the owner landed on the generic error page. The create form
 * now prepares web sized copies in the browser when the selected
 * pictures are large in total.
 */

const prisma = new PrismaClient();
const suffix = Date.now().toString().slice(-8);
const productName = `Picture Upload Test ${suffix}`;
const productSlug = `picture-upload-test-${suffix}`;

test.afterAll(async () => {
  await prisma.product.deleteMany({ where: { slug: productSlug } });
  await prisma.$disconnect();
  const folder = path.join(process.cwd(), "public", "products");
  const files = await readdir(folder).catch(() => []);
  await Promise.all(
    files
      .filter((file) => file.startsWith(`${productSlug}-`))
      .map((file) => unlink(path.join(folder, file)).catch(() => undefined)),
  );
});

async function paddedJpeg(name: string) {
  const source = await readFile(
    path.join(process.cwd(), "public", "brand", "coming-soon-hero.jpg"),
  );
  const targetBytes = Math.floor(4.3 * 1024 * 1024);
  return {
    name,
    mimeType: "image/jpeg",
    buffer: Buffer.concat([
      source,
      Buffer.alloc(Math.max(0, targetBytes - source.length)),
    ]),
  };
}

test("admin creates a product with several large phone pictures", async ({
  page,
}) => {
  test.setTimeout(120_000);

  await page.goto("/login");
  await page.locator('input[name="email"]').fill("admin@gade.test");
  await page.locator('input[name="password"]').fill("AdminPass123!");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);

  await page.goto("/admin/products/new");
  await page.locator("#new-name").fill(productName);
  await page.locator("#new-category").selectOption({ index: 1 });
  await page
    .locator("#new-description")
    .fill("A product created by the large picture regression test.");

  await page.getByLabel("New colour name").fill("Black");
  await page.getByRole("button", { name: "Add colour" }).click();

  for (let slot = 0; slot < 5; slot += 1) {
    await page
      .locator(`#product-image-${slot}`)
      .setInputFiles(await paddedJpeg(`phone-picture-${slot + 1}.jpg`));
  }
  await page
    .locator("#cimg-0-0")
    .setInputFiles(await paddedJpeg("phone-picture-black.jpg"));

  await page.getByRole("button", { name: "Add variant" }).click();
  await page.locator("#v0-colour").selectOption("Black");
  await page.locator("#v0-size").fill("M");
  await page.locator("#v0-price").fill("2499");
  await page.locator("#v0-stock").fill("7");

  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page.getByText("Product created with 6 pictures.")).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByText("We hit a snag.")).toHaveCount(0);

  await page.goto("/admin/products");
  await expect(page.getByText(productName)).toBeVisible();

  await page.goto("/?preview=live");
  await page.goto(`/shop/${productSlug}`);
  await expect(
    page.getByRole("heading", { name: productName }),
  ).toBeVisible();
});
