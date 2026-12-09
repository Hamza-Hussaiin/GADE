import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/db";
import {
  cancelOwnOrder,
  createReturnRequest,
  getLatestReturnRequest,
  placeOrder,
  resolveReturnRequest,
  transitionOrder,
} from "@/server/services/orders";

/**
 * Order status safety slice (owner decision 2026-12-08).
 *
 * A forward move is gated by a confirm step in the UI; this suite
 * proves the service half: a step-back correction moves the order
 * one step back along the forward chain, is recorded as a correction
 * in the order history and the audit log, sends NO customer or team
 * email, and never touches stock. Final states stay locked.
 *
 * With no RESEND_API_KEY the mailer is the log implementation, so
 * the sends are observed on console.info (same harness as the order
 * email matrix).
 */

function db() {
  const client = getDb();
  if (!client) throw new Error("Integration database is not configured.");
  return client;
}

let adminId: string;
let customerId: string;
const logged: string[] = [];

const CUSTOMER_MAIL = "customer@gade.test";

const ADDRESS = {
  name: "Safety Customer",
  mobile: "03001234567",
  line: "1 Test Street",
  city: "Lahore",
  province: "Punjab",
} as const;

beforeAll(async () => {
  vi.spyOn(console, "info").mockImplementation((...args: unknown[]) => {
    logged.push(args.map(String).join(" "));
  });
  const client = db();
  const admin = await client.user.findUnique({
    where: { email: "admin@gade.test" },
  });
  if (!admin) throw new Error("Seed did not create the Super Admin.");
  adminId = admin.id;

  const customer = await client.user.create({
    data: {
      email: `safety-${randomUUID()}@gade.test`,
      name: "Safety Customer",
      passwordHash: "not-a-real-hash",
      role: "customer",
    },
  });
  customerId = customer.id;
});

function mailCount(kind: string, to: string): number {
  return logged.filter(
    (line) =>
      line.includes(`[mailer:log] ${kind} email queued for ${to} `) ||
      line.includes(`[mailer:log] ${kind} email queued for ${to} (`),
  ).length;
}

const CUSTOMER_KINDS = [
  "order-received",
  "order-confirmed",
  "order-packed",
  "order-shipped",
  "order-delivered",
  "order-canceled",
  "order-return-requested",
  "order-refunded",
  "order-return-declined",
];
const TEAM_KINDS = [
  "admin-new-order",
  "admin-order-canceled",
  "admin-return-requested",
  "admin-refund-issued",
];

function mailCounts(): number[] {
  return [
    ...CUSTOMER_KINDS.map((kind) => mailCount(kind, CUSTOMER_MAIL)),
    ...TEAM_KINDS.map((kind) => mailCount(kind, "admin@gade.test")),
  ];
}

async function freshVariant(stock: number) {
  const client = db();
  const suffix = randomUUID().slice(0, 8);
  const category = await client.category.create({
    data: { name: `SS Cat ${suffix}`, slug: `ss-cat-${suffix}` },
  });
  const product = await client.product.create({
    data: {
      name: `SS Product ${suffix}`,
      slug: `ss-product-${suffix}`,
      description: "Status safety test product.",
      categoryId: category.id,
    },
  });
  return client.productVariant.create({
    data: {
      productId: product.id,
      sku: `SS-${suffix}`,
      size: "M",
      colour: "Black",
      pricePaisa: 100_000,
      stock,
    },
  });
}

async function placeCodOrder(variantId: string) {
  return placeOrder({
    userId: customerId,
    checkoutId: randomUUID(),
    lines: [{ variantId, qty: 1 }],
    address: { ...ADDRESS, email: CUSTOMER_MAIL },
    paymentMethod: "cod",
    saveAddress: false,
  });
}

async function walkTo(orderId: string, target: "confirmed" | "packed" | "shipped" | "delivered") {
  const chain = ["confirmed", "packed", "shipped", "delivered"] as const;
  for (const to of chain) {
    await transitionOrder(orderId, to, {
      actorId: adminId,
      actorKind: "staff",
      courier: to === "shipped" ? "TCS" : undefined,
      tracking: to === "shipped" ? "SSTRACK1" : undefined,
    });
    if (to === target) break;
  }
}

describe("step-back corrections", () => {
  it("steps packed back to confirmed with no email, marked as a correction, stock untouched", async () => {
    const variant = await freshVariant(5);
    const order = await placeCodOrder(variant.id);
    await walkTo(order.id, "packed");
    const before = mailCounts();
    const stockBefore = (await db().productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock;
    const eventsBefore = await db().orderEvent.count({ where: { orderId: order.id } });

    const corrected = await transitionOrder(order.id, "confirmed", {
      actorId: adminId,
      actorKind: "staff",
      isCorrection: true,
    });
    expect(corrected.status).toBe("confirmed");
    expect(mailCounts()).toEqual(before);

    const stockAfter = (await db().productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock;
    expect(stockAfter).toBe(stockBefore);

    const events = await db().orderEvent.findMany({
      where: { orderId: order.id },
      orderBy: { createdAt: "asc" },
    });
    expect(events.length).toBe(eventsBefore + 1);
    expect(events[events.length - 1]!.note).toMatch(/^Correction: stepped back from Packed to Confirmed\./);
    const audit = await db().auditLog.findFirst({
      where: { entityId: order.id, action: "order.transition" },
      orderBy: { createdAt: "desc" },
    });
    expect(audit).not.toBeNull();
    expect(audit!.newValue as Record<string, unknown>).toMatchObject({
      status: "confirmed",
      correction: true,
    });
  });

  it("steps confirmed back to pending with no email", async () => {
    const variant = await freshVariant(5);
    const order = await placeCodOrder(variant.id);
    await walkTo(order.id, "confirmed");
    const before = mailCounts();
    const corrected = await transitionOrder(order.id, "pending", {
      actorId: adminId,
      actorKind: "staff",
      isCorrection: true,
    });
    expect(corrected.status).toBe("pending");
    expect(mailCounts()).toEqual(before);
  });

  it("steps shipped back to packed and keeps the courier and tracking", async () => {
    const variant = await freshVariant(5);
    const order = await placeCodOrder(variant.id);
    await walkTo(order.id, "shipped");
    const before = mailCounts();
    const corrected = await transitionOrder(order.id, "packed", {
      actorId: adminId,
      actorKind: "staff",
      isCorrection: true,
    });
    expect(corrected.status).toBe("packed");
    expect(corrected.courier).toBe("TCS");
    expect(corrected.tracking).toBe("SSTRACK1");
    expect(mailCounts()).toEqual(before);
  });

  it("refuses a step back from delivered, canceled and refunded", async () => {
    const variant = await freshVariant(5);
    const delivered = await placeCodOrder(variant.id);
    await walkTo(delivered.id, "delivered");
    await expect(
      transitionOrder(delivered.id, "shipped", {
        actorId: adminId,
        actorKind: "staff",
        isCorrection: true,
      }),
    ).rejects.toThrow("cannot move from delivered to shipped");

    const canceled = await placeCodOrder(variant.id);
    await cancelOwnOrder(customerId, canceled.id);
    await expect(
      transitionOrder(canceled.id, "confirmed", {
        actorId: adminId,
        actorKind: "staff",
        isCorrection: true,
      }),
    ).rejects.toThrow("cannot move from canceled to confirmed");

    const refunded = await placeCodOrder(variant.id);
    await walkTo(refunded.id, "delivered");
    const full = await db().order.findUniqueOrThrow({
      where: { id: refunded.id },
      include: { items: true },
    });
    await createReturnRequest(customerId, refunded.id, {
      reason: "Changed my mind",
      itemIds: [full.items[0]!.id],
      photo: null,
    });
    const request = await getLatestReturnRequest(refunded.id);
    if (!request) throw new Error("Return request was not recorded.");
    await resolveReturnRequest(adminId, request.id, "refunded");
    await expect(
      transitionOrder(refunded.id, "delivered", {
        actorId: adminId,
        actorKind: "staff",
        isCorrection: true,
      }),
    ).rejects.toThrow("cannot move from refunded to delivered");
  });

  it("refuses a correction from a non-staff actor", async () => {
    const variant = await freshVariant(5);
    const order = await placeCodOrder(variant.id);
    await walkTo(order.id, "confirmed");
    await expect(
      transitionOrder(order.id, "pending", {
        actorId: customerId,
        actorKind: "customer",
        isCorrection: true,
      }),
    ).rejects.toThrow("Only staff can correct an order status.");
  });

  it("does not let a correction smuggle a forward move", async () => {
    const variant = await freshVariant(5);
    const order = await placeCodOrder(variant.id);
    await expect(
      transitionOrder(order.id, "confirmed", {
        actorId: adminId,
        actorKind: "staff",
        isCorrection: true,
      }),
    ).rejects.toThrow("cannot move from pending to confirmed");
  });
});
