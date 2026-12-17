import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  formatInternalOrderNumber,
  formatPublicOrderId,
  PUBLIC_ORDER_ID_CHARSET,
} from "@/lib/order-machine";
import { getDb } from "@/server/db";
import { mailer } from "@/server/mailer";
import { allocatePublicOrderId } from "@/server/services/order-number";
import {
  listOrdersAdmin,
  placeOrder,
  transitionOrder,
} from "@/server/services/orders";

/**
 * Two order identifiers (owner request, 2026-12-18).
 * Internal Order Numbers continue the existing sequence and stay
 * admin only. New customers receive a random GADE-XXXXXX Public
 * Order ID. Existing GADE-000009 style orders remain unchanged.
 */

function db() {
  const client = getDb();
  if (!client) throw new Error("Integration database is not configured.");
  return client;
}

let adminId: string;
let customerId: string;
let variantId: string;

const ADDRESS = {
  name: "Order Number Customer",
  mobile: "03001234567",
  line: "1 Test Street",
  city: "Lahore",
  province: "Punjab",
} as const;

async function directOrder(
  internalNumber: number,
  customerName: string,
  publicId: string | null = null,
) {
  return db().order.create({
    data: {
      internalNumber,
      publicId,
      checkoutId: randomUUID(),
      userId: customerId,
      customerName,
      customerEmail: "order-numbers@gade.test",
      mobile: ADDRESS.mobile,
      addressLine: ADDRESS.line,
      city: ADDRESS.city,
      province: ADDRESS.province,
      subtotalPaisa: 100_000,
      shippingPaisa: 0,
      totalPaisa: 100_000,
    },
  });
}

async function currentMaximumInternalNumber(): Promise<number> {
  const result = await db().order.aggregate({
    _max: { internalNumber: true },
  });
  return result._max.internalNumber ?? 0;
}

async function placeCodOrder() {
  return placeOrder({
    userId: customerId,
    checkoutId: randomUUID(),
    lines: [{ variantId, qty: 1 }],
    address: { ...ADDRESS, email: "order-numbers@gade.test" },
    paymentMethod: "cod",
    saveAddress: false,
  });
}

beforeAll(async () => {
  const client = db();
  const admin = await client.user.findUnique({
    where: { email: "admin@gade.test" },
  });
  if (!admin) throw new Error("Seed did not create the Super Admin.");
  adminId = admin.id;

  const customer = await client.user.create({
    data: {
      email: `order-numbers-${randomUUID()}@gade.test`,
      name: ADDRESS.name,
      passwordHash: "not-a-real-hash",
      role: "customer",
    },
  });
  customerId = customer.id;

  const suffix = randomUUID().slice(0, 8);
  const category = await client.category.create({
    data: { name: `ON Cat ${suffix}`, slug: `on-cat-${suffix}` },
  });
  const product = await client.product.create({
    data: {
      name: `ON Product ${suffix}`,
      slug: `on-product-${suffix}`,
      description: "Order number integration test product.",
      categoryId: category.id,
    },
  });
  const variant = await client.productVariant.create({
    data: {
      productId: product.id,
      sku: `ON-${suffix}`,
      size: "M",
      colour: "Black",
      pricePaisa: 100_000,
      stock: 200,
    },
  });
  variantId = variant.id;
});

afterAll(() => {
  vi.restoreAllMocks();
});

describe("two order identifiers", () => {
  it("continues the internal sequence from the existing order count", async () => {
    const existingMaximum = await currentMaximumInternalNumber();
    const legacyInternal = existingMaximum + 1;
    const legacy = await directOrder(
      legacyInternal,
      "Existing Sequence Customer",
    );
    await db().orderNumberCounter.upsert({
      where: { id: 1 },
      create: { id: 1, value: legacyInternal },
      update: { value: legacyInternal },
    });

    const first = await placeCodOrder();
    const second = await placeCodOrder();

    expect(formatPublicOrderId(legacy)).toBe(
      `GADE-${formatInternalOrderNumber(legacyInternal)}`,
    );
    expect(first.internalNumber).toBe(legacyInternal + 1);
    expect(second.internalNumber).toBe(legacyInternal + 2);
    for (const order of [first, second]) {
      expect(order.publicId).toMatch(/^GADE-[A-HJ-KM-NP-Z2-9]{6}$/);
      expect(
        order.publicId!.slice("GADE-".length).replace(/[^A-Z]/g, "").length,
      ).toBeGreaterThanOrEqual(3);
      expect(
        order.publicId!.slice("GADE-".length).replace(/[^A-Z]/g, "").length,
      ).toBeGreaterThanOrEqual(3);
    }
    expect(first.publicId).not.toBe(second.publicId);
  });

  it("assigns unique public IDs and consecutive internal numbers to many orders", async () => {
    const orders: Array<Awaited<ReturnType<typeof placeCodOrder>>> = [];
    for (let i = 0; i < 30; i += 1) {
      orders.push(await placeCodOrder());
    }

    expect(new Set(orders.map((order) => order.publicId)).size).toBe(30);
    expect(new Set(orders.map((order) => order.internalNumber)).size).toBe(30);
    orders.forEach((order, index) => {
      expect(order.publicId).toMatch(/^GADE-[A-HJ-KM-NP-Z2-9]{6}$/);
      expect(
        order.publicId!.slice("GADE-".length).replace(/[^A-Z]/g, "").length,
      ).toBeGreaterThanOrEqual(3);
      if (index > 0) {
        expect(order.internalNumber).toBe(
          orders[index - 1]!.internalNumber + 1,
        );
      }
    });
  });

  it("keeps internal numbers unique and consecutive under concurrent placement", async () => {
    const before = await currentMaximumInternalNumber();
    const orders = await Promise.all(
      Array.from({ length: 8 }, () => placeCodOrder()),
    );
    const internalNumbers = orders
      .map((order) => order.internalNumber)
      .sort((a, b) => a - b);

    expect(internalNumbers).toEqual(
      Array.from({ length: 8 }, (_, index) => before + index + 1),
    );
    expect(new Set(orders.map((order) => order.publicId)).size).toBe(8);
  });

  it("retries a public ID candidate already used by an existing order", async () => {
    const internalNumber = (await currentMaximumInternalNumber()) + 1;
    await directOrder(
      internalNumber,
      "Collision Fixture",
      "GADE-7K4P9X",
    );
    const indexes = [..."7K4P9X8M3Q7Z"].map((character) =>
      PUBLIC_ORDER_ID_CHARSET.indexOf(character),
    );

    const allocated = await allocatePublicOrderId(
      async (candidate) =>
        Boolean(
          await db().order.findUnique({
            where: { publicId: candidate },
            select: { id: true },
          }),
        ),
      () => indexes.shift()!,
    );

    expect(allocated).toBe("GADE-8M3Q7Z");
  });

  it("keeps a legacy order unchanged and finds every identifier in admin search", async () => {
    const legacyInternal = (await currentMaximumInternalNumber()) + 1;
    const legacy = await directOrder(
      legacyInternal,
      "Legacy Order Customer",
    );
    await db().orderNumberCounter.upsert({
      where: { id: 1 },
      create: { id: 1, value: legacyInternal },
      update: { value: legacyInternal },
    });
    const current = await placeCodOrder();
    const legacyPublicId = formatPublicOrderId(legacy);

    expect(legacy.publicId).toBeNull();
    expect(legacyPublicId).toBe(
      `GADE-${formatInternalOrderNumber(legacyInternal)}`,
    );
    expect(current.internalNumber).toBe(legacyInternal + 1);
    expect(current.publicId).toMatch(/^GADE-[A-HJ-KM-NP-Z2-9]{6}$/);

    for (const search of [
      legacyPublicId,
      formatInternalOrderNumber(legacyInternal),
      String(legacyInternal),
    ]) {
      const results = await listOrdersAdmin({ search });
      expect(results.map((order) => order.id), search).toContain(legacy.id);
    }

    for (const search of [
      current.publicId!,
      current.publicId!.slice("GADE-".length),
      formatInternalOrderNumber(current.internalNumber),
      String(current.internalNumber),
    ]) {
      const results = await listOrdersAdmin({ search });
      expect(results.map((order) => order.id), search).toContain(current.id);
    }
  });

  it("passes only the public ID to customer and team emails", async () => {
    const received = vi.spyOn(mailer, "sendOrderReceived");
    const confirmed = vi.spyOn(mailer, "sendOrderConfirmed");
    const team = vi.spyOn(mailer, "sendAdminNewOrder");

    const order = await placeCodOrder();
    await transitionOrder(order.id, "confirmed", {
      actorId: adminId,
      actorKind: "staff",
    });

    expect(order.publicId).toMatch(/^GADE-[A-HJ-KM-NP-Z2-9]{6}$/);
    expect(received).toHaveBeenCalledWith(
      "order-numbers@gade.test",
      expect.objectContaining({ publicId: order.publicId }),
    );
    expect(confirmed).toHaveBeenCalledWith(
      "order-numbers@gade.test",
      expect.objectContaining({ publicId: order.publicId }),
    );
    expect(team).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ publicId: order.publicId }),
    );
    for (const call of [
      ...received.mock.calls,
      ...confirmed.mock.calls,
      ...team.mock.calls,
    ]) {
      expect(JSON.stringify(call)).not.toContain(
        formatInternalOrderNumber(order.internalNumber),
      );
    }
  });
});
