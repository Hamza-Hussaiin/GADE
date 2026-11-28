import type {
  Address,
  Order,
  OrderItem,
  OrderEvent,
  OrderStatus,
  PaymentMethod,
  ShippingZone,
} from "@prisma/client";
import { getDb } from "@/server/db";
import { AuthError } from "@/server/auth/permissions";
import { logAudit } from "@/server/auth/audit";
import { adjustStock } from "@/server/services/inventory";
import { getVariantDetails, type VariantDetail } from "@/server/services/catalog";
import { enabledMethods } from "@/server/services/payments";
import {
  canTransition,
  findTransition,
  formatOrderNumber,
  type OrderStatusValue,
  type TransitionActor,
} from "@/lib/order-machine";
import { computeTotals } from "@/lib/shipping";
import { normalizePkMobile } from "@/lib/pk";

/**
 * Orders + checkout (M4). Rules enforced here, nowhere else:
 *
 * - Prices, shipping and totals are ALWAYS recomputed server-side from
 *   the database (AGENTS.md); browser numbers are never trusted.
 * - Status changes go ONLY through `transitionOrder` (FR-ORD-3), which
 *   enforces the PRD section 6 state machine, writes an OrderEvent for
 *   every change (FR-ORD-12) and restores stock on cancel (FR-ORD-6).
 * - Stock changes go ONLY through the inventory service. Checkout first
 *   holds a 15-minute StockReservation (FR-CHK-5); placing the order
 *   consumes the hold and decrements stock atomically per line, so
 *   concurrent buyers cannot oversell (FR-CHK-6).
 */

export { formatOrderNumber };

const RESERVATION_MINUTES = 15;

function requireDb() {
  const db = getDb();
  if (!db) {
    throw new AuthError(
      "UNAVAILABLE",
      "Ordering is unavailable until a database is connected.",
    );
  }
  return db;
}

/* ------------------------------- settings ------------------------------ */

export interface CheckoutSettings {
  allowGuestCheckout: boolean;
  codFeePaisa: number;
  freeDeliveryThresholdPaisa: number | null;
  returnWindowDays: number;
  raw: Record<string, unknown>;
}

export async function getCheckoutSettings(): Promise<CheckoutSettings> {
  const db = getDb();
  const raw: Record<string, unknown> = {};
  if (db) {
    const rows = await db.siteSetting.findMany();
    for (const row of rows) raw[row.key] = row.value;
  }
  const num = (v: unknown, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? v : fallback;
  return {
    allowGuestCheckout: raw["allow_guest_checkout"] === true,
    codFeePaisa: num(raw["cod_fee_paisa"], 0),
    freeDeliveryThresholdPaisa:
      typeof raw["free_delivery_threshold_paisa"] === "number"
        ? raw["free_delivery_threshold_paisa"]
        : null,
    returnWindowDays: num(raw["return_window_days"], 7),
    raw,
  };
}

export async function updateCheckoutSettings(
  actorId: string,
  patch: Partial<{
    allowGuestCheckout: boolean;
    codFeePaisa: number;
    freeDeliveryThresholdPaisa: number | null;
    codEnabled: boolean;
  }>,
): Promise<void> {
  const db = requireDb();
  const entries: Array<[string, unknown]> = [];
  if (patch.allowGuestCheckout !== undefined)
    entries.push(["allow_guest_checkout", patch.allowGuestCheckout]);
  if (patch.codFeePaisa !== undefined)
    entries.push(["cod_fee_paisa", patch.codFeePaisa]);
  if (patch.freeDeliveryThresholdPaisa !== undefined)
    entries.push([
      "free_delivery_threshold_paisa",
      patch.freeDeliveryThresholdPaisa,
    ]);
  if (patch.codEnabled !== undefined)
    entries.push(["pay.cod_enabled", patch.codEnabled]);
  for (const [key, value] of entries) {
    await db.siteSetting.upsert({
      where: { key },
      create: { key, value: value as object },
      update: { value: value as object },
    });
  }
  await logAudit({
    actorId,
    action: "settings.checkout",
    entity: "site_setting",
    entityId: null,
    newValue: patch as Record<string, unknown>,
  });
}

/* ----------------------------- shipping zones -------------------------- */

export async function listZones(): Promise<ShippingZone[]> {
  const db = getDb();
  if (!db) return [];
  return db.shippingZone.findMany({ orderBy: { createdAt: "asc" } });
}

export async function saveZone(
  actorId: string,
  input: {
    id?: string;
    name: string;
    matchType: "city" | "province" | "all";
    matchValue: string | null;
    feePaisa: number;
    isActive: boolean;
  },
): Promise<ShippingZone> {
  const db = requireDb();
  const data = {
    name: input.name.trim(),
    matchType: input.matchType,
    matchValue: input.matchType === "all" ? null : input.matchValue?.trim() || null,
    feePaisa: Math.max(0, Math.round(input.feePaisa)),
    isActive: input.isActive,
  };
  const zone = input.id
    ? await db.shippingZone.update({ where: { id: input.id }, data })
    : await db.shippingZone.create({ data });
  await logAudit({
    actorId,
    action: input.id ? "shipping.zone_update" : "shipping.zone_create",
    entity: "shipping_zone",
    entityId: zone.id,
    newValue: data,
  });
  return zone;
}

export async function deleteZone(actorId: string, id: string): Promise<void> {
  const db = requireDb();
  await db.shippingZone.delete({ where: { id } });
  await logAudit({
    actorId,
    action: "shipping.zone_delete",
    entity: "shipping_zone",
    entityId: id,
  });
}

/* ------------------------------ reservations --------------------------- */

async function reservedQty(
  variantId: string,
  excludeCheckoutId: string,
): Promise<number> {
  const db = requireDb();
  const rows = await db.stockReservation.findMany({
    where: {
      variantId,
      state: "active",
      expiresAt: { gt: new Date() },
      checkoutId: { not: excludeCheckoutId },
    },
    select: { qty: true },
  });
  return rows.reduce((sum, r) => sum + r.qty, 0);
}

/** Units a checkout may still claim for a variant right now. */
export async function availableFor(
  detail: VariantDetail,
  checkoutId: string,
): Promise<number> {
  const held = await reservedQty(detail.variantId, checkoutId);
  return Math.max(0, detail.stock - held);
}

/**
 * (Re)write the caller's 15-minute hold for the given lines (FR-CHK-5).
 * Throws VALIDATION when any line exceeds the available stock.
 */
export async function reserveStock(
  checkoutId: string,
  lines: ReadonlyArray<{ variantId: string; qty: number }>,
): Promise<void> {
  const db = requireDb();
  const details = await getVariantDetails(lines.map((l) => l.variantId));
  for (let i = 0; i < lines.length; i++) {
    const detail = details[i];
    if (!detail.available) {
      throw new AuthError("VALIDATION", "An item in your cart is no longer available.");
    }
    const free = await availableFor(detail, checkoutId);
    if (lines[i].qty > free) {
      throw new AuthError(
        "VALIDATION",
        `Only ${free} left in stock for ${detail.productName}.`,
      );
    }
  }
  const expiresAt = new Date(Date.now() + RESERVATION_MINUTES * 60_000);
  await db.$transaction(async (tx) => {
    await tx.stockReservation.updateMany({
      where: { checkoutId, state: "active" },
      data: { state: "released" },
    });
    for (const line of lines) {
      await tx.stockReservation.create({
        data: { variantId: line.variantId, checkoutId, qty: line.qty, expiresAt },
      });
    }
  });
}

async function consumeReservations(checkoutId: string): Promise<void> {
  const db = requireDb();
  await db.stockReservation.updateMany({
    where: { checkoutId, state: "active" },
    data: { state: "consumed" },
  });
}

export async function releaseReservations(checkoutId: string): Promise<void> {
  const db = requireDb();
  await db.stockReservation.updateMany({
    where: { checkoutId, state: "active" },
    data: { state: "released" },
  });
}

/* ------------------------------- addresses ----------------------------- */

export async function listAddresses(userId: string): Promise<Address[]> {
  const db = getDb();
  if (!db) return [];
  return db.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
}

export interface AddressInput {
  label?: string | null;
  name: string;
  mobile: string;
  line: string;
  city: string;
  province: string;
  note?: string | null;
  isDefault?: boolean;
}

export function validateAddress(input: AddressInput): AddressInput {
  const mobile = normalizePkMobile(input.mobile);
  if (!mobile) {
    throw new AuthError("VALIDATION", "Enter a valid Pakistani mobile (03XX-XXXXXXX).");
  }
  for (const [field, value] of Object.entries({
    name: input.name,
    line: input.line,
    city: input.city,
    province: input.province,
  })) {
    if (!value || value.trim().length < 2) {
      throw new AuthError("VALIDATION", `Please fill in your ${field}.`);
    }
  }
  return { ...input, mobile, name: input.name.trim(), line: input.line.trim(), city: input.city.trim(), province: input.province.trim() };
}

export async function saveAddress(
  userId: string,
  input: AddressInput,
  id?: string,
): Promise<Address> {
  const db = requireDb();
  const clean = validateAddress(input);
  const data = {
    label: clean.label?.trim() || null,
    name: clean.name,
    mobile: clean.mobile,
    line: clean.line,
    city: clean.city,
    province: clean.province,
    note: clean.note?.trim() || null,
    isDefault: clean.isDefault ?? false,
  };
  if (data.isDefault) {
    await db.address.updateMany({ where: { userId }, data: { isDefault: false } });
  }
  if (id) {
    const existing = await db.address.findFirst({ where: { id, userId } });
    if (!existing) throw new AuthError("VALIDATION", "Address not found.");
    return db.address.update({ where: { id }, data });
  }
  return db.address.create({ data: { ...data, userId } });
}

export async function deleteAddress(userId: string, id: string): Promise<void> {
  const db = requireDb();
  await db.address.deleteMany({ where: { id, userId } });
}

/* ------------------------------ place order ---------------------------- */

export interface PlaceOrderInput {
  userId: string | null;
  checkoutId: string;
  lines: ReadonlyArray<{ variantId: string; qty: number }>;
  address: AddressInput & { email?: string | null };
  paymentMethod: PaymentMethod;
  saveAddress: boolean;
}

export type OrderWithItems = Order & { items: OrderItem[]; events: OrderEvent[] };

export async function placeOrder(input: PlaceOrderInput): Promise<Order> {
  const db = requireDb();
  const settings = await getCheckoutSettings();
  if (!input.userId && !settings.allowGuestCheckout) {
    throw new AuthError("UNAUTHENTICATED", "Please log in to check out.");
  }
  const methods = enabledMethods(settings.raw);
  if (!methods.some((m) => m.method === input.paymentMethod)) {
    throw new AuthError("VALIDATION", "That payment method is not available.");
  }
  const address = validateAddress(input.address);
  if (input.lines.length === 0) {
    throw new AuthError("VALIDATION", "Your cart is empty.");
  }

  // Fresh hold, then server-side prices (never the browser's).
  await reserveStock(input.checkoutId, input.lines);
  const details = await getVariantDetails(input.lines.map((l) => l.variantId));
  const lines = input.lines.map((line, i) => ({ line, detail: details[i] }));
  const zones = await listZones();
  const totals = computeTotals({
    lines: lines.map(({ line, detail }) => ({
      pricePaisa: detail.pricePaisa,
      qty: line.qty,
    })),
    zones,
    city: address.city,
    province: address.province,
    paymentMethod: input.paymentMethod,
    codFeePaisa: settings.codFeePaisa,
    freeDeliveryThresholdPaisa: settings.freeDeliveryThresholdPaisa,
  });

  // Decrement stock through the inventory service only (FR-CHK-6). The
  // reservation above guarantees availability; if a decrement still
  // fails, compensate the earlier ones and surface the error.
  const decremented: Array<{ variantId: string; qty: number }> = [];
  try {
    for (const { line } of lines) {
      await adjustStock(line.variantId, -line.qty, "order", input.userId, "Order placement");
      decremented.push(line);
    }
  } catch (error) {
    for (const line of decremented) {
      await adjustStock(line.variantId, line.qty, "release", input.userId, "Order placement rollback");
    }
    await releaseReservations(input.checkoutId);
    throw error;
  }

  const order = await db.order.create({
    data: {
      userId: input.userId,
      paymentMethod: input.paymentMethod,
      paymentStatus: "unpaid",
      customerName: address.name,
      customerEmail: input.address.email ?? null,
      mobile: address.mobile,
      addressLine: address.line,
      city: address.city,
      province: address.province,
      note: address.note ?? null,
      subtotalPaisa: totals.subtotalPaisa,
      shippingPaisa: totals.shippingPaisa,
      codFeePaisa: totals.codFeePaisa,
      totalPaisa: totals.totalPaisa,
      items: {
        create: lines.map(({ line, detail }) => ({
          variantId: detail.variantId,
          productName: detail.productName,
          variantLabel: [detail.colour, detail.size].filter(Boolean).join(" / ") || "Standard",
          sku: detail.sku,
          imageUrl: detail.imageUrl,
          pricePaisa: detail.pricePaisa,
          qty: line.qty,
        })),
      },
      events: {
        create: {
          actorId: input.userId,
          fromStatus: null,
          toStatus: "pending",
          note: "Order placed (Cash on Delivery)",
        },
      },
    },
  });
  await consumeReservations(input.checkoutId);

  if (input.userId && input.saveAddress) {
    await saveAddress(input.userId, address).catch(() => undefined);
  }
  return order;
}

/* ------------------------------ transitions ---------------------------- */

export interface TransitionOptions {
  actorId: string | null;
  actorKind: TransitionActor;
  courier?: string | null;
  tracking?: string | null;
  note?: string | null;
}

/**
 * THE order status path (FR-ORD-3). Enforces the state machine, applies
 * side effects (cancel restores stock, FR-ORD-6; COD delivery collects
 * the cash; refund marks the payment refunded) and records the event.
 * Staff permission for the specific move is checked by the caller via
 * `findTransition(...).permission` + requirePermission, because the
 * session lives in the action layer.
 */
export async function transitionOrder(
  orderId: string,
  to: OrderStatus,
  opts: TransitionOptions,
): Promise<Order> {
  const db = requireDb();
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) throw new AuthError("VALIDATION", "Order not found.");
  const from = order.status as OrderStatusValue;
  const rule = findTransition(from, to as OrderStatusValue, opts.actorKind);
  if (!rule) {
    await logAudit({
      actorId: opts.actorId,
      action: "order.illegal_transition",
      entity: "order",
      entityId: orderId,
      oldValue: { from },
      newValue: { to },
    });
    throw new AuthError("VALIDATION", `An order cannot move from ${from} to ${to}.`);
  }
  for (const field of rule.requires ?? []) {
    if (!opts[field]?.trim()) {
      throw new AuthError("VALIDATION", `Courier and tracking are required to ship an order.`);
    }
  }
  if (to === "return_requested") {
    const settings = await getCheckoutSettings();
    const deliveredEvent = await db.orderEvent.findFirst({
      where: { orderId, toStatus: "delivered" },
      orderBy: { createdAt: "desc" },
    });
    if (deliveredEvent) {
      const days = (Date.now() - deliveredEvent.createdAt.getTime()) / 86_400_000;
      if (days > settings.returnWindowDays) {
        throw new AuthError("VALIDATION", "The return window for this order has closed.");
      }
    }
  }

  const data: Record<string, unknown> = { status: to };
  if (to === "shipped") {
    data.courier = opts.courier?.trim();
    data.tracking = opts.tracking?.trim();
  }
  if (to === "delivered" && order.paymentMethod === "cod" && order.paymentStatus === "unpaid") {
    data.paymentStatus = "cod_collected";
  }
  if (to === "refunded") {
    data.paymentStatus = "refunded";
  }

  const updated = await db.order.update({ where: { id: orderId }, data });
  await db.orderEvent.create({
    data: {
      orderId,
      actorId: opts.actorId,
      fromStatus: order.status,
      toStatus: to,
      note: opts.note?.trim() || null,
    },
  });

  if (to === "canceled") {
    for (const item of order.items) {
      if (item.variantId) {
        await adjustStock(item.variantId, item.qty, "release", opts.actorId, `Order ${formatOrderNumber(order.number)} canceled`);
      }
    }
  }
  await logAudit({
    actorId: opts.actorId,
    action: "order.transition",
    entity: "order",
    entityId: orderId,
    oldValue: { status: from },
    newValue: { status: to },
  });
  return updated;
}

/** Customer cancel (FR-ORD-7) — ownership checked here. */
export async function cancelOwnOrder(userId: string, orderId: string): Promise<Order> {
  const db = requireDb();
  const order = await db.order.findFirst({ where: { id: orderId, userId } });
  if (!order) throw new AuthError("VALIDATION", "Order not found.");
  if (!canTransition(order.status as OrderStatusValue, "canceled", "customer")) {
    throw new AuthError("VALIDATION", "This order can no longer be canceled.");
  }
  return transitionOrder(orderId, "canceled", { actorId: userId, actorKind: "customer" });
}

/** Customer return request (FR-ORD-8, delivered orders only). */
export async function requestReturn(userId: string, orderId: string, note?: string): Promise<Order> {
  const db = requireDb();
  const order = await db.order.findFirst({ where: { id: orderId, userId } });
  if (!order) throw new AuthError("VALIDATION", "Order not found.");
  return transitionOrder(orderId, "return_requested", { actorId: userId, actorKind: "customer", note });
}

/* -------------------------------- queries ------------------------------ */

export async function listOrdersForUser(userId: string): Promise<OrderWithItems[]> {
  const db = getDb();
  if (!db) return [];
  return db.order.findMany({
    where: { userId },
    include: { items: true, events: { orderBy: { createdAt: "asc" } } },
    orderBy: { createdAt: "desc" },
  });
}

export async function getOrderForUser(userId: string, id: string): Promise<OrderWithItems | null> {
  const db = getDb();
  if (!db) return null;
  return db.order.findFirst({
    where: { id, userId },
    include: { items: true, events: { orderBy: { createdAt: "asc" } } },
  });
}

export interface AdminOrderFilters {
  status?: string;
  paymentMethod?: string;
  city?: string;
  search?: string;
}

export async function listOrdersAdmin(filters: AdminOrderFilters): Promise<Order[]> {
  const db = getDb();
  if (!db) return [];
  const where: Record<string, unknown> = {};
  if (filters.status) where.status = filters.status;
  if (filters.paymentMethod) where.paymentMethod = filters.paymentMethod;
  if (filters.city) where.city = { equals: filters.city, mode: "insensitive" };
  if (filters.search) {
    const term = filters.search.trim();
    const numberMatch = /^GADE-(\d+)$/i.exec(term);
    where.OR = numberMatch
      ? [{ number: parseInt(numberMatch[1], 10) }]
      : [
          { customerName: { contains: term, mode: "insensitive" } },
          { mobile: { contains: term } },
        ];
  }
  return db.order.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

export async function getOrderAdmin(id: string): Promise<OrderWithItems | null> {
  const db = getDb();
  if (!db) return null;
  return db.order.findUnique({
    where: { id },
    include: { items: true, events: { orderBy: { createdAt: "asc" } } },
  });
}
