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
 * Order email matrix (owner request, 2026-12-08; FR-NTF-1 extended).
 *
 * Team notifications go to the Brand Settings contact email, every
 * active Super Admin, and every ACTIVE staff account whose
 * permissions include orders.view or orders.process, de-duplicated.
 * The customer receives exactly one email per status change:
 * received at placement, then confirmed, packed, shipped, delivered,
 * canceled, return requested, refunded, and a dedicated notice when
 * a return is declined (never a second delivered email).
 *
 * With no RESEND_API_KEY the mailer is the log implementation, so
 * the sends are observed on console.info.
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
const BRAND_MAIL = "gade.official01@gmail.com";
const STAFF_VIEW = "staff-view@gade.test";
const STAFF_PROCESS = "staff-process@gade.test";
const STAFF_NO_ORDERS = "staff-no-orders@gade.test";
const STAFF_SUSPENDED = "staff-suspended@gade.test";

const ADDRESS = {
  name: "Matrix Customer",
  mobile: "03001234567",
  line: "1 Test Street",
  city: "Lahore",
  province: "Punjab",
} as const;

async function makeStaff(
  email: string,
  status: "active" | "suspended",
  permissions: Record<string, boolean>,
): Promise<void> {
  await db().user.create({
    data: {
      email,
      name: `Fixture ${email}`,
      passwordHash: "not-a-real-hash",
      role: "staff",
      status,
      permissions,
    },
  });
}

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
      email: `matrix-${randomUUID()}@gade.test`,
      name: "Matrix Customer",
      passwordHash: "not-a-real-hash",
      role: "customer",
    },
  });
  customerId = customer.id;

  await makeStaff(STAFF_VIEW, "active", {
    "orders.view": true,
    "orders.process": false,
  });
  await makeStaff(STAFF_PROCESS, "active", {
    "orders.view": false,
    "orders.process": true,
  });
  await makeStaff(STAFF_NO_ORDERS, "active", {
    "orders.view": false,
    "orders.process": false,
    "catalog.manage": true,
  });
  await makeStaff(STAFF_SUSPENDED, "suspended", { "orders.view": true });
  // A staff account sharing the brand contact address: the recipient
  // builder must de-duplicate it against the Brand Settings email.
  await makeStaff(BRAND_MAIL, "active", { "orders.view": true });
});

function mailCount(kind: string, to: string): number {
  return logged.filter(
    (line) =>
      line.includes(`[mailer:log] ${kind} email queued for ${to} `) ||
      line.includes(`[mailer:log] ${kind} email queued for ${to} (`),
  ).length;
}

async function freshVariant(stock: number) {
  const client = db();
  const suffix = randomUUID().slice(0, 8);
  const category = await client.category.create({
    data: { name: `EM Cat ${suffix}`, slug: `em-cat-${suffix}` },
  });
  const product = await client.product.create({
    data: {
      name: `EM Product ${suffix}`,
      slug: `em-product-${suffix}`,
      description: "Order email matrix test product.",
      categoryId: category.id,
    },
  });
  return client.productVariant.create({
    data: {
      productId: product.id,
      sku: `EM-${suffix}`,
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

async function walkToDelivered(orderId: string): Promise<void> {
  for (const to of ["confirmed", "packed", "shipped", "delivered"] as const) {
    await transitionOrder(orderId, to, {
      actorId: adminId,
      actorKind: "staff",
      courier: to === "shipped" ? "TCS" : undefined,
      tracking: to === "shipped" ? "EMTRACK1" : undefined,
    });
  }
}

async function requestReturnFor(orderId: string) {
  const full = await db().order.findUniqueOrThrow({
    where: { id: orderId },
    include: { items: true },
  });
  await createReturnRequest(customerId, orderId, {
    reason: "Changed my mind",
    itemIds: [full.items[0]!.id],
    photo: null,
  });
  const request = await getLatestReturnRequest(orderId);
  if (!request) throw new Error("Return request was not recorded.");
  return request;
}

describe("team notification recipients", () => {
  it("includes related staff, excludes unrelated and suspended staff, de-duplicates", async () => {
    const watched = [
      "admin@gade.test",
      BRAND_MAIL,
      STAFF_VIEW,
      STAFF_PROCESS,
      STAFF_NO_ORDERS,
      STAFF_SUSPENDED,
    ];
    const before = watched.map((to) => mailCount("admin-new-order", to));
    const variant = await freshVariant(5);
    await placeCodOrder(variant.id);
    const after = watched.map((to) => mailCount("admin-new-order", to));
    // Super Admin, brand contact (once, although a staff account
    // shares the address), staff with orders.view, staff with
    // orders.process.
    expect(after[0]).toBe(before[0]! + 1);
    expect(after[1]).toBe(before[1]! + 1);
    expect(after[2]).toBe(before[2]! + 1);
    expect(after[3]).toBe(before[3]! + 1);
    // Staff without order permissions and suspended staff get nothing.
    expect(after[4]).toBe(before[4]);
    expect(after[5]).toBe(before[5]);
  });
});

describe("customer email on every status change", () => {
  it("emails the customer at received, confirmed, packed, shipped and delivered", async () => {
    const kinds = [
      "order-received",
      "order-confirmed",
      "order-packed",
      "order-shipped",
      "order-delivered",
    ];
    const before = kinds.map((kind) => mailCount(kind, CUSTOMER_MAIL));
    const variant = await freshVariant(5);
    const order = await placeCodOrder(variant.id);
    await walkToDelivered(order.id);
    kinds.forEach((kind, i) => {
      expect(mailCount(kind, CUSTOMER_MAIL), kind).toBe(before[i]! + 1);
    });
  });

  it("does not notify the team for routine processing steps", async () => {
    const teamKinds = [
      "admin-order-canceled",
      "admin-return-requested",
      "admin-refund-issued",
    ];
    const before = teamKinds.map((kind) => mailCount(kind, "admin@gade.test"));
    const variant = await freshVariant(5);
    const order = await placeCodOrder(variant.id);
    await walkToDelivered(order.id);
    teamKinds.forEach((kind, i) => {
      expect(mailCount(kind, "admin@gade.test"), kind).toBe(before[i]);
    });
  });

  it("emails the customer and the team when the customer cancels", async () => {
    const variant = await freshVariant(5);
    const order = await placeCodOrder(variant.id);
    const customerBefore = mailCount("order-canceled", CUSTOMER_MAIL);
    const teamBefore = ["admin@gade.test", STAFF_VIEW].map((to) =>
      mailCount("admin-order-canceled", to),
    );
    await cancelOwnOrder(customerId, order.id);
    expect(mailCount("order-canceled", CUSTOMER_MAIL)).toBe(customerBefore + 1);
    ["admin@gade.test", STAFF_VIEW].forEach((to, i) => {
      expect(mailCount("admin-order-canceled", to)).toBe(teamBefore[i]! + 1);
    });
  });

  it("emails the customer and the team when staff cancel", async () => {
    const variant = await freshVariant(5);
    const order = await placeCodOrder(variant.id);
    const customerBefore = mailCount("order-canceled", CUSTOMER_MAIL);
    const teamBefore = mailCount("admin-order-canceled", "admin@gade.test");
    await transitionOrder(order.id, "canceled", {
      actorId: adminId,
      actorKind: "staff",
    });
    expect(mailCount("order-canceled", CUSTOMER_MAIL)).toBe(customerBefore + 1);
    expect(mailCount("admin-order-canceled", "admin@gade.test")).toBe(
      teamBefore + 1,
    );
  });

  it("acknowledges the return request, then emails the refund to customer and team", async () => {
    const variant = await freshVariant(5);
    const order = await placeCodOrder(variant.id);
    await walkToDelivered(order.id);
    const customerAckBefore = mailCount("order-return-requested", CUSTOMER_MAIL);
    const teamAckBefore = mailCount("admin-return-requested", STAFF_VIEW);
    const request = await requestReturnFor(order.id);
    expect(mailCount("order-return-requested", CUSTOMER_MAIL)).toBe(
      customerAckBefore + 1,
    );
    expect(mailCount("admin-return-requested", STAFF_VIEW)).toBe(
      teamAckBefore + 1,
    );

    const customerRefundBefore = mailCount("order-refunded", CUSTOMER_MAIL);
    const teamRefundBefore = ["admin@gade.test", STAFF_PROCESS].map((to) =>
      mailCount("admin-refund-issued", to),
    );
    await resolveReturnRequest(adminId, request.id, "refunded");
    expect(mailCount("order-refunded", CUSTOMER_MAIL)).toBe(
      customerRefundBefore + 1,
    );
    ["admin@gade.test", STAFF_PROCESS].forEach((to, i) => {
      expect(mailCount("admin-refund-issued", to)).toBe(teamRefundBefore[i]! + 1);
    });
  });

  it("sends the decline notice and NOT a second delivered email when a return is declined", async () => {
    const variant = await freshVariant(5);
    const order = await placeCodOrder(variant.id);
    await walkToDelivered(order.id);
    const request = await requestReturnFor(order.id);
    const deliveredBefore = mailCount("order-delivered", CUSTOMER_MAIL);
    const declinedBefore = mailCount("order-return-declined", CUSTOMER_MAIL);
    await resolveReturnRequest(adminId, request.id, "declined");
    expect(mailCount("order-return-declined", CUSTOMER_MAIL)).toBe(
      declinedBefore + 1,
    );
    expect(mailCount("order-delivered", CUSTOMER_MAIL)).toBe(deliveredBefore);
  });
});
