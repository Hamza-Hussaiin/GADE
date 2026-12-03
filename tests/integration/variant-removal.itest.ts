import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import { adjustStock } from "@/server/services/inventory";
import { removeVariant } from "@/server/services/catalog";

/**
 * Variant removal (owner request, 2026-12-03): removing a variant
 * removes it everywhere it is connected to — its stock movements go
 * with it — while past orders keep their purchase-time snapshots
 * with the variant link set to null.
 */

function db() {
  const client = getDb();
  if (!client) throw new Error("Integration database is not configured.");
  return client;
}

let adminId: string;

beforeAll(async () => {
  const admin = await db().user.findUnique({
    where: { email: "admin@gade.test" },
  });
  if (!admin) throw new Error("Seed did not create the Super Admin.");
  adminId = admin.id;
});

async function freshVariant() {
  const client = db();
  const suffix = randomUUID().slice(0, 8);
  const category = await client.category.create({
    data: { name: `IT Cat ${suffix}`, slug: `it-cat-${suffix}` },
  });
  const product = await client.product.create({
    data: {
      name: `IT Product ${suffix}`,
      slug: `it-product-${suffix}`,
      description: "Integration test product.",
      categoryId: category.id,
    },
  });
  const variant = await client.productVariant.create({
    data: {
      productId: product.id,
      sku: `IT-${suffix}`,
      size: "M",
      colour: "Black",
      pricePaisa: 100_000,
      stock: 0,
    },
  });
  return { product, variant };
}

describe("removeVariant", () => {
  it("deletes the variant and its stock movements, and audits the removal", async () => {
    const { variant } = await freshVariant();
    await adjustStock(variant.id, 5, "initial", adminId, "Initial stock");
    expect(
      await db().stockMovement.count({ where: { variantId: variant.id } }),
    ).toBeGreaterThan(0);

    await removeVariant(adminId, variant.id);

    expect(
      await db().productVariant.findUnique({ where: { id: variant.id } }),
    ).toBeNull();
    expect(
      await db().stockMovement.count({ where: { variantId: variant.id } }),
    ).toBe(0);
    const audit = await db().auditLog.findFirst({
      where: { action: "product.variant.remove", entityId: variant.id },
    });
    expect(audit).not.toBeNull();
  });

  it("keeps past order lines as snapshots with the link set to null", async () => {
    const { product, variant } = await freshVariant();
    const order = await db().order.create({
      data: {
        customerName: "Integration Customer",
        mobile: "03001234567",
        addressLine: "1 Test Street",
        city: "Lahore",
        province: "Punjab",
        subtotalPaisa: 100_000,
        shippingPaisa: 0,
        totalPaisa: 100_000,
        items: {
          create: {
            variantId: variant.id,
            productName: product.name,
            variantLabel: "Black / M",
            sku: variant.sku,
            pricePaisa: 100_000,
            qty: 1,
          },
        },
      },
      include: { items: true },
    });

    await removeVariant(adminId, variant.id);

    const item = await db().orderItem.findUnique({
      where: { id: order.items[0].id },
    });
    expect(item).not.toBeNull();
    expect(item?.variantId).toBeNull();
    expect(item?.sku).toBe(variant.sku);
    expect(item?.pricePaisa).toBe(100_000);
  });

  it("refuses a variant that does not exist", async () => {
    await expect(
      removeVariant(adminId, `missing-${randomUUID()}`),
    ).rejects.toThrow("Variant not found.");
  });
});
