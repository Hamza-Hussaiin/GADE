import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import {
  createProduct,
  getVariantDetails,
  updateProduct,
  updateVariant,
} from "@/server/services/catalog";
import { placeOrder } from "@/server/services/orders";
import type { ProductInput } from "@/server/catalog-schemas";

/**
 * Product discounts (owner request, 2026-12-18): the discounted
 * price is the real charged price everywhere. These tests pin the
 * money path end to end: variant resolution, order totals and item
 * snapshots, admin editing the percentage on and off, a variant
 * price change reapplying the percentage, existing orders never
 * repricing, and the database refusing an out of range percentage.
 */

function db() {
  const client = getDb();
  if (!client) throw new Error("Integration database is not configured.");
  return client;
}

let adminId: string;
let customerId: string;
let categoryId: string;

const ADDRESS = {
  name: "Discount Customer",
  mobile: "03001234567",
  line: "1 Test Street",
  city: "Lahore",
  province: "Punjab",
} as const;

beforeAll(async () => {
  const client = db();
  const admin = await client.user.findUnique({
    where: { email: "admin@gade.test" },
  });
  if (!admin) throw new Error("Seed did not create the Super Admin.");
  adminId = admin.id;

  const customer = await client.user.create({
    data: {
      email: `discount-${randomUUID()}@gade.test`,
      name: "Discount Customer",
      passwordHash: "not-a-real-hash",
      role: "customer",
    },
  });
  customerId = customer.id;

  const suffix = randomUUID().slice(0, 8);
  const category = await client.category.create({
    data: { name: `Discount Cat ${suffix}`, slug: `discount-cat-${suffix}` },
  });
  categoryId = category.id;
});

function productInput(
  suffix: string,
  discountPercent: number,
): ProductInput {
  return {
    name: `Discount Product ${suffix}`,
    slug: `discount-product-${suffix}`,
    description: "A product used by the discount integration tests.",
    fabric: null,
    careNotes: null,
    sizeGuide: null,
    categoryId,
    isActive: true,
    colours: ["Black"],
    discountPercent,
  };
}

/** A product created through the real admin service path. */
async function freshDiscountedProduct(
  discountPercent: number,
  pricePaisa: number,
  stock = 10,
) {
  const suffix = randomUUID().slice(0, 8);
  const product = await createProduct(
    adminId,
    productInput(suffix, discountPercent),
    [
      {
        sku: `DISC-${suffix}`,
        size: "M",
        colour: "Black",
        pricePaisa,
        initialStock: stock,
        isActive: true,
      },
    ],
  );
  return { product, variant: product.variants[0], suffix };
}

async function placeCodOrder(variantId: string, qty: number) {
  return placeOrder({
    userId: customerId,
    checkoutId: randomUUID(),
    lines: [{ variantId, qty }],
    address: { ...ADDRESS, email: "discount@gade.test" },
    paymentMethod: "cod",
    saveAddress: false,
  });
}

describe("product discounts charge the sale price", () => {
  it("resolves variant details at the discounted price with the original kept for display", async () => {
    // The owner's reference: Rs.1,229 at 7 percent pays Rs.1,143.
    const { variant } = await freshDiscountedProduct(7, 122900);
    const [detail] = await getVariantDetails([variant.id]);
    expect(detail.pricePaisa).toBe(114300);
    expect(detail.originalPricePaisa).toBe(122900);
    expect(detail.discountPercent).toBe(7);
    expect(detail.available).toBe(true);
  });

  it("leaves the price untouched at 0 percent, odd paisa included", async () => {
    const { variant } = await freshDiscountedProduct(0, 122950);
    const [detail] = await getVariantDetails([variant.id]);
    expect(detail.pricePaisa).toBe(122950);
    expect(detail.originalPricePaisa).toBe(122950);
    expect(detail.discountPercent).toBe(0);
  });

  it("snapshots the discounted unit price and total on the placed order", async () => {
    const { variant } = await freshDiscountedProduct(10, 220000);
    const order = await placeCodOrder(variant.id, 2);
    // Pays 2 x PKR 1,980, not 2 x PKR 2,200.
    expect(order.subtotalPaisa).toBe(396000);
    expect(order.totalPaisa).toBe(
      order.subtotalPaisa + order.shippingPaisa + order.codFeePaisa,
    );
    const item = await db().orderItem.findFirst({
      where: { orderId: order.id },
    });
    expect(item?.pricePaisa).toBe(198000);
    expect(item?.qty).toBe(2);
  });

  it("never reprices an existing order when the discount changes later", async () => {
    const { product, variant, suffix } = await freshDiscountedProduct(
      10,
      200000,
    );
    const order = await placeCodOrder(variant.id, 1);
    expect(order.subtotalPaisa).toBe(180000);

    await updateProduct(adminId, product.id, productInput(suffix, 50));
    const [detail] = await getVariantDetails([variant.id]);
    expect(detail.pricePaisa).toBe(100000);

    const stored = await db().order.findUnique({ where: { id: order.id } });
    const item = await db().orderItem.findFirst({
      where: { orderId: order.id },
    });
    expect(stored?.subtotalPaisa).toBe(180000);
    expect(item?.pricePaisa).toBe(180000);
  });

  it("admin can switch the discount off and normal pricing returns", async () => {
    const { product, variant, suffix } = await freshDiscountedProduct(
      25,
      200000,
    );
    let [detail] = await getVariantDetails([variant.id]);
    expect(detail.pricePaisa).toBe(150000);

    await updateProduct(adminId, product.id, productInput(suffix, 0));
    [detail] = await getVariantDetails([variant.id]);
    expect(detail.pricePaisa).toBe(200000);
    expect(detail.discountPercent).toBe(0);
  });

  it("a variant price change reapplies the percentage automatically", async () => {
    const { variant } = await freshDiscountedProduct(10, 200000);
    await updateVariant(adminId, variant.id, {
      sku: variant.sku,
      size: "M",
      colour: "Black",
      pricePaisa: 300000,
      isActive: true,
    });
    const [detail] = await getVariantDetails([variant.id]);
    expect(detail.originalPricePaisa).toBe(300000);
    expect(detail.pricePaisa).toBe(270000);
  });

  it("the database refuses an out of range percentage outright", async () => {
    const { product } = await freshDiscountedProduct(10, 200000);
    await expect(
      db().product.update({
        where: { id: product.id },
        data: { discountPercent: 91 },
      }),
    ).rejects.toThrow();
    await expect(
      db().product.update({
        where: { id: product.id },
        data: { discountPercent: -5 },
      }),
    ).rejects.toThrow();
    const stored = await db().product.findUnique({
      where: { id: product.id },
    });
    expect(stored?.discountPercent).toBe(10);
  });
});
