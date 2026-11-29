import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import { adjustStock } from "@/server/services/inventory";
import {
  createReturnRequest,
  placeOrder,
  transitionOrder,
} from "@/server/services/orders";

/**
 * Money-path integrity (audit test cases TC-01…TC-05), promoted from the
 * audit's one-off reproductions into a permanent suite. These are the
 * regressions that must never come back: overselling the last unit,
 * duplicate orders from a replayed checkout, partial returns restocking
 * (or refunding) the whole order, and rejected return attempts leaving
 * orphan rows behind.
 */

function db() {
  const client = getDb();
  if (!client) throw new Error("Integration database is not configured.");
  return client;
}

let adminId: string;
let customerId: string;

const ADDRESS = {
  name: "Integration Customer",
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
      email: `customer-${randomUUID()}@gade.test`,
      name: "Integration Customer",
      passwordHash: "not-a-real-hash",
      role: "customer",
    },
  });
  customerId = customer.id;
});

/** A fresh variant on a throwaway product, with exact opening stock. */
async function freshVariant(stock: number, pricePaisa = 100_000) {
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
  return client.productVariant.create({
    data: {
      productId: product.id,
      sku: `IT-${suffix}`,
      size: "M",
      colour: "Black",
      pricePaisa,
      stock,
    },
  });
}

async function stockOf(variantId: string): Promise<number> {
  const variant = await db().productVariant.findUnique({
    where: { id: variantId },
  });
  return variant?.stock ?? -1;
}

async function placeCodOrder(
  lines: Array<{ variantId: string; qty: number }>,
  checkoutId = randomUUID(),
) {
  return placeOrder({
    userId: customerId,
    checkoutId,
    lines,
    address: { ...ADDRESS, email: "customer@gade.test" },
    paymentMethod: "cod",
    saveAddress: false,
  });
}

async function deliver(orderId: string) {
  for (const to of ["confirmed", "packed", "shipped", "delivered"] as const) {
    await transitionOrder(orderId, to, {
      actorId: adminId,
      actorKind: "staff",
      courier: to === "shipped" ? "TCS" : undefined,
      tracking: to === "shipped" ? "IT-TRACK-1" : undefined,
    });
  }
}

describe("TC-01 — concurrent decrements cannot oversell the last unit", () => {
  it("exactly one of two racing sales succeeds, and the ledger agrees", async () => {
    const variant = await freshVariant(1);
    const results = await Promise.allSettled([
      adjustStock(variant.id, -1, "order", adminId),
      adjustStock(variant.id, -1, "order", adminId),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(await stockOf(variant.id)).toBe(0);

    const movements = await db().stockMovement.findMany({
      where: { variantId: variant.id },
    });
    const ledgerSum = movements.reduce((sum, m) => sum + m.delta, 0);
    expect(ledgerSum).toBe(-1);
  });
});

describe("TC-02 — a replayed checkout creates exactly one order", () => {
  it("two concurrent submits with one checkoutId share one order", async () => {
    const variant = await freshVariant(5);
    const checkoutId = randomUUID();
    const [a, b] = await Promise.all([
      placeCodOrder([{ variantId: variant.id, qty: 2 }], checkoutId),
      placeCodOrder([{ variantId: variant.id, qty: 2 }], checkoutId),
    ]);
    expect(a.id).toBe(b.id);
    const orders = await db().order.findMany({ where: { checkoutId } });
    expect(orders).toHaveLength(1);
    expect(await stockOf(variant.id)).toBe(3);
  });
});

describe("TC-03 — a partial return restocks and refunds only its items", () => {
  it("the unreturned item keeps its stock and stays paid", async () => {
    const returned = await freshVariant(4);
    const kept = await freshVariant(4);
    const order = await placeCodOrder([
      { variantId: returned.id, qty: 1 },
      { variantId: kept.id, qty: 1 },
    ]);
    expect(await stockOf(returned.id)).toBe(3);
    expect(await stockOf(kept.id)).toBe(3);
    await deliver(order.id);

    const withItems = await db().order.findUnique({
      where: { id: order.id },
      include: { items: true },
    });
    const returnedItem = withItems?.items.find(
      (item) => item.variantId === returned.id,
    );
    if (!returnedItem) throw new Error("Order item missing.");

    await createReturnRequest(customerId, order.id, {
      reason: "Wrong size",
      itemIds: [returnedItem.id],
      photo: null,
    });
    const refunded = await transitionOrder(order.id, "refunded", {
      actorId: adminId,
      actorKind: "staff",
    });

    expect(await stockOf(returned.id)).toBe(4);
    expect(await stockOf(kept.id)).toBe(3);
    expect(refunded.paymentStatus).toBe("partially_refunded");
  });
});

describe("TC-05 — rejected return attempts leave nothing behind", () => {
  it("an empty item list fails and creates no request row", async () => {
    const variant = await freshVariant(2);
    const order = await placeCodOrder([{ variantId: variant.id, qty: 1 }]);
    await deliver(order.id);
    await expect(
      createReturnRequest(customerId, order.id, {
        reason: "Changed my mind",
        itemIds: [],
        photo: null,
      }),
    ).rejects.toThrow();
    const rows = await db().returnRequest.findMany({
      where: { orderId: order.id },
    });
    expect(rows).toHaveLength(0);
  });

  it("a return on a non-delivered order fails and creates no row", async () => {
    const variant = await freshVariant(2);
    const order = await placeCodOrder([{ variantId: variant.id, qty: 1 }]);
    const withItems = await db().order.findUnique({
      where: { id: order.id },
      include: { items: true },
    });
    const itemId = withItems?.items[0]?.id;
    if (!itemId) throw new Error("Order item missing.");
    await expect(
      createReturnRequest(customerId, order.id, {
        reason: "Too early",
        itemIds: [itemId],
        photo: null,
      }),
    ).rejects.toThrow();
    const rows = await db().returnRequest.findMany({
      where: { orderId: order.id },
    });
    expect(rows).toHaveLength(0);
  });
});
