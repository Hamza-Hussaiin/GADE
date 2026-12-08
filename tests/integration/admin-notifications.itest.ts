import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/db";
import {
  cancelOwnOrder,
  createReturnRequest,
  placeOrder,
  transitionOrder,
} from "@/server/services/orders";

/**
 * Team order notifications (owner request, 2026-12-03; extended
 * 2026-12-08). The store team hears about a new order, a
 * cancellation (whoever canceled it), a return request and a
 * refund. Recipients are the Brand Settings contact email, every
 * active Super Admin and every active staff account with the
 * orders.view or orders.process permission, de-duplicated; the
 * recipient matrix and the per status customer emails are covered
 * in depth by order-emails.itest.ts. With no RESEND_API_KEY the
 * mailer is the log implementation, so the notifications are
 * observed on console.info.
 */

function db() {
  const client = getDb();
  if (!client) throw new Error("Integration database is not configured.");
  return client;
}

let adminId: string;
let customerId: string;
const logged: string[] = [];

const ADDRESS = {
  name: "Notify Customer",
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
      email: `notify-${randomUUID()}@gade.test`,
      name: "Notify Customer",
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

const ADMIN_RECIPIENTS = ["admin@gade.test", "gade.official01@gmail.com"];

async function freshVariant(stock: number) {
  const client = db();
  const suffix = randomUUID().slice(0, 8);
  const category = await client.category.create({
    data: { name: `NT Cat ${suffix}`, slug: `nt-cat-${suffix}` },
  });
  const product = await client.product.create({
    data: {
      name: `NT Product ${suffix}`,
      slug: `nt-product-${suffix}`,
      description: "Notification test product.",
      categoryId: category.id,
    },
  });
  return client.productVariant.create({
    data: {
      productId: product.id,
      sku: `NT-${suffix}`,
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
    address: { ...ADDRESS, email: "customer@gade.test" },
    paymentMethod: "cod",
    saveAddress: false,
  });
}

describe("admin order notifications", () => {
  it("emails the store when a new order is placed", async () => {
    const variant = await freshVariant(5);
    const before = ADMIN_RECIPIENTS.map((to) =>
      mailCount("admin-new-order", to),
    );
    await placeCodOrder(variant.id);
    ADMIN_RECIPIENTS.forEach((to, i) => {
      expect(mailCount("admin-new-order", to)).toBe(before[i]! + 1);
    });
    // The customer received email still goes out as before.
    expect(mailCount("order-received", "customer@gade.test")).toBe(1);
  });

  it("emails the store when the customer cancels", async () => {
    const variant = await freshVariant(5);
    const order = await placeCodOrder(variant.id);
    const before = ADMIN_RECIPIENTS.map((to) =>
      mailCount("admin-order-canceled", to),
    );
    await cancelOwnOrder(customerId, order.id);
    ADMIN_RECIPIENTS.forEach((to, i) => {
      expect(mailCount("admin-order-canceled", to)).toBe(before[i]! + 1);
    });
  });

  it("emails the store when staff cancel an order too", async () => {
    const variant = await freshVariant(5);
    const order = await placeCodOrder(variant.id);
    const before = ADMIN_RECIPIENTS.map((to) =>
      mailCount("admin-order-canceled", to),
    );
    await transitionOrder(order.id, "canceled", {
      actorId: adminId,
      actorKind: "staff",
    });
    ADMIN_RECIPIENTS.forEach((to, i) => {
      expect(mailCount("admin-order-canceled", to)).toBe(before[i]! + 1);
    });
  });

  it("emails the store when a return is requested", async () => {
    const variant = await freshVariant(5);
    const order = await placeCodOrder(variant.id);
    for (const to of ["confirmed", "packed", "shipped", "delivered"] as const) {
      await transitionOrder(order.id, to, {
        actorId: adminId,
        actorKind: "staff",
        courier: to === "shipped" ? "TCS" : undefined,
        tracking: to === "shipped" ? "NT-TRACK-1" : undefined,
      });
    }
    const full = await db().order.findUniqueOrThrow({
      where: { id: order.id },
      include: { items: true },
    });
    const before = ADMIN_RECIPIENTS.map((to) =>
      mailCount("admin-return-requested", to),
    );
    await createReturnRequest(customerId, order.id, {
      reason: "Size is tight",
      itemIds: [full.items[0]!.id],
      photo: null,
    });
    ADMIN_RECIPIENTS.forEach((to, i) => {
      expect(mailCount("admin-return-requested", to)).toBe(before[i]! + 1);
    });
  });
});
