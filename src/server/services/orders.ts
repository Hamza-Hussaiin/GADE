import { Prisma } from "@prisma/client";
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
import { AuthError, hasPermission } from "@/server/auth/permissions";
import { logAudit } from "@/server/auth/audit";
import { adjustStockTx } from "@/server/services/inventory";
import { getVariantDetails, type VariantDetail } from "@/server/services/catalog";
import { enabledMethods } from "@/server/services/payments";
import { getBrand } from "@/server/services/brand";
import {
  canTransition,
  findStepBackTransition,
  findTransition,
  formatPublicOrderId,
  ORDER_STATUS_LABELS,
  parseOrderNumberSearch,
  type OrderStatusValue,
  type TransitionActor,
} from "@/lib/order-machine";
import { computeTotals } from "@/lib/shipping";
import { normalizePkMobile } from "@/lib/pk";
import { formatPKR } from "@/lib/money";
import { mailer, type OrderEmailData } from "@/server/mailer";
import { allocatePublicOrderId } from "@/server/services/order-number";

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

export { formatPublicOrderId };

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

/**
 * Team order notifications (owner request, 2026-12-03; recipients
 * extended 2026-12-08). Recipients are the store contact email from
 * Brand Settings, every active Super Admin account, and every
 * active staff account whose work touches orders (the orders.view
 * or orders.process permission), de-duplicated by email. Suspended
 * or deactivated accounts receive nothing. The events are a new
 * order, a cancellation (whoever canceled it), a return request and
 * a refund being issued. Best effort like every order email: a
 * failure is logged and never fails the order.
 */
async function adminNotificationRecipients(): Promise<string[]> {
  const db = requireDb();
  const recipients = new Set<string>();
  const brand = await getBrand();
  if (brand.email.trim()) {
    recipients.add(brand.email.trim().toLowerCase());
  }
  const admins = await db.user.findMany({
    where: { role: "super_admin", status: "active" },
    select: { email: true },
  });
  for (const admin of admins) {
    recipients.add(admin.email.toLowerCase());
  }
  const staff = await db.user.findMany({
    where: { role: "staff", status: "active" },
    select: { email: true, role: true, status: true, permissions: true },
  });
  for (const member of staff) {
    if (
      hasPermission(member, "orders.view") ||
      hasPermission(member, "orders.process")
    ) {
      recipients.add(member.email.toLowerCase());
    }
  }
  return [...recipients];
}

type AdminMailMethod =
  | "sendAdminNewOrder"
  | "sendAdminOrderCanceled"
  | "sendAdminReturnRequested"
  | "sendAdminRefundIssued";

async function notifyAdmins(
  method: AdminMailMethod,
  data: OrderEmailData,
): Promise<void> {
  try {
    const recipients = await adminNotificationRecipients();
    for (const to of recipients) {
      await mailer[method](to, data);
    }
  } catch (error) {
    console.error(`[orders] admin notification ${method} failed`, error);
  }
}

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
  const expiresAt = new Date(Date.now() + RESERVATION_MINUTES * 60_000);
  // Audit MAJ-01: the availability check and the reservation write now
  // happen in ONE transaction that first takes a row lock on every
  // variant (sorted, to avoid deadlocks). Concurrent checkouts for the
  // same variant serialise here instead of both passing against the
  // same last units — the old code checked outside the transaction.
  await db.$transaction(async (tx) => {
    const ids = [...new Set(lines.map((l) => l.variantId))].sort();
    for (const id of ids) {
      await tx.$queryRaw`SELECT id FROM "product_variants" WHERE id = ${id} FOR UPDATE`;
    }
    const variants = await tx.productVariant.findMany({
      where: { id: { in: ids } },
      include: { product: { select: { name: true, isActive: true } } },
    });
    const byId = new Map(variants.map((v) => [v.id, v]));
    for (const line of lines) {
      const variant = byId.get(line.variantId);
      if (!variant || !variant.isActive || !variant.product.isActive) {
        throw new AuthError("VALIDATION", "An item in your cart is no longer available.");
      }
      const heldRows = await tx.stockReservation.findMany({
        where: {
          variantId: line.variantId,
          state: "active",
          expiresAt: { gt: new Date() },
          checkoutId: { not: checkoutId },
        },
        select: { qty: true },
      });
      const held = heldRows.reduce((sum, r) => sum + r.qty, 0);
      const free = Math.max(0, variant.stock - held);
      if (line.qty > free) {
        throw new AuthError(
          "VALIDATION",
          `Only ${free} left in stock for ${variant.product.name}.`,
        );
      }
    }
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

/**
 * Assign the next Internal Order Number inside the order
 * transaction. Locking the singleton counter row serialises order
 * placement at this point, so concurrent checkouts cannot receive
 * the same number. Because the counter update and order insert are
 * in one transaction, a rollback also rolls the counter back and
 * leaves no gap. Taking the maximum of the counter and existing
 * orders also self-heals if an order was inserted directly or by
 * older code during deployment.
 */
async function nextInternalOrderNumber(
  tx: Prisma.TransactionClient,
): Promise<number> {
  await tx.$executeRaw`
    INSERT INTO "order_number_counter" ("id", "value")
    SELECT 1, COALESCE(MAX("number"), 0) FROM "orders"
    ON CONFLICT ("id") DO NOTHING
  `;
  const counter = await tx.$queryRaw<Array<{ value: number }>>`
    SELECT "value" FROM "order_number_counter" WHERE "id" = 1 FOR UPDATE
  `;
  const existing = await tx.$queryRaw<Array<{ value: number }>>`
    SELECT COALESCE(MAX("number"), 0)::int AS "value" FROM "orders"
  `;
  const next = Math.max(counter[0]?.value ?? 0, existing[0]?.value ?? 0) + 1;
  await tx.orderNumberCounter.update({
    where: { id: 1 },
    data: { value: next },
  });
  // Keep the legacy autoincrement sequence in step as a fallback
  // for direct inserts. Checkout itself always uses the counter.
  await tx.$executeRaw`
    SELECT setval(pg_get_serial_sequence('orders', 'number'), ${next}, true)
  `;
  return next;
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

  // Idempotent replay (audit MAJ-02): a retry, double-click or
  // replayed submit of the same checkout returns the order it already
  // created instead of placing (and decrementing) a twin.
  const existing = await db.order.findUnique({
    where: { checkoutId: input.checkoutId },
  });
  if (existing) return existing;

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

  // One transaction (audit MAJ-03): the order row, every stock
  // decrement (through the inventory service's transactional core,
  // FR-CHK-6) and the reservation consumption commit together or roll
  // back together. A failure can no longer strand decremented stock
  // with no order behind it.
  //
  // New orders receive a random Public Order ID (owner request,
  // 2026-12-18), while the Internal Order Number continues the
  // existing sequence for admin only. Public ID allocation checks
  // the unique column first. If another order wins the same
  // candidate between that check and the insert, the transaction
  // rolls back, including the internal counter, and a fresh public
  // candidate is tried. Retries are bounded.
  let order: Order | null = null;
  try {
    for (let attempt = 0; attempt < 20 && !order; attempt += 1) {
      const publicId = await allocatePublicOrderId(async (candidate) =>
        Boolean(
          await db.order.findUnique({
            where: { publicId: candidate },
            select: { id: true },
          }),
        ),
      );
      if (publicId === null) break;

      try {
        order = await db.$transaction(async (tx) => {
          const internalNumber = await nextInternalOrderNumber(tx);
          const created = await tx.order.create({
            data: {
              internalNumber,
              publicId,
              userId: input.userId,
              checkoutId: input.checkoutId,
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
          for (const { line } of lines) {
            await adjustStockTx(tx, line.variantId, -line.qty, "order", input.userId, "Order placement");
          }
          await tx.stockReservation.updateMany({
            where: { checkoutId: input.checkoutId, state: "active" },
            data: { state: "consumed" },
          });
          return created;
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          // Two identical submits raced past the replay check: return
          // the winner. Otherwise this was a random-number collision
          // and the loop tries another public ID candidate.
          const winner = await db.order.findUnique({
            where: { checkoutId: input.checkoutId },
          });
          if (winner) return winner;
          continue;
        }
        throw error;
      }
    }
  } catch (error) {
    await releaseReservations(input.checkoutId).catch(() => undefined);
    throw error;
  }

  if (!order) {
    await releaseReservations(input.checkoutId).catch(() => undefined);
    throw new AuthError(
      "UNAVAILABLE",
      "We could not assign an order ID. Please try placing your order again.",
    );
  }

  // Order received email (FR-NTF-1, audit MAJ-19). A mail failure
  // never fails the order; it is logged and checkout completes. The
  // idempotent replay paths above return before this point, so a
  // retried submit never sends a second copy.
  const itemSummary = lines
    .map(
      ({ line, detail }) =>
        `${line.qty} × ${detail.productName} (${[detail.colour, detail.size].filter(Boolean).join(" / ") || "Standard"})`,
    )
    .join("\n");
  if (order.customerEmail) {
    try {
      await mailer.sendOrderReceived(order.customerEmail, {
        publicId: formatPublicOrderId(order),
        totalFormatted: formatPKR(order.totalPaisa),
        itemSummary,
      });
    } catch (error) {
      console.error(
        `[orders] received email for order ${order.id} failed`,
        error,
      );
    }
  }
  // The store is told about the new order too (owner request,
  // 2026-12-03). The replay paths returned earlier, so a retried
  // submit never notifies twice.
  await notifyAdmins("sendAdminNewOrder", {
    publicId: formatPublicOrderId(order),
    totalFormatted: formatPKR(order.totalPaisa),
    itemSummary,
    customerName: order.customerName,
  });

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
  /**
   * Customer notice override for the return decision: resolving a
   * return request as declined moves the order back to delivered,
   * but the customer must get the dedicated declined notice, never
   * the ordinary delivered email. Set by resolveReturnRequest only.
   */
  customerNotice?: "return-declined";
  /**
   * Step-back correction (order status safety slice): the move is
   * one of STEP_BACK_TRANSITIONS, recorded as a correction, and
   * sends NO customer or team email. Set by transitionAction only,
   * after the staff orders.process check.
   */
  isCorrection?: boolean;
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
  if (opts.isCorrection && opts.actorKind !== "staff") {
    throw new AuthError("VALIDATION", "Only staff can correct an order status.");
  }
  // A correction is validated against the step-back table, not the
  // forward state machine, so a forward rule can never be smuggled
  // in as a silent correction (and vice versa).
  const rule = opts.isCorrection
    ? findStepBackTransition(from, to as OrderStatusValue)
    : findTransition(from, to as OrderStatusValue, opts.actorKind);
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

  // Audit MAJ-04/05: the status write, the event and every restock now
  // commit in ONE transaction, and the write is guarded on the status
  // it validated — two simultaneous transitions can no longer both
  // pass and double-restock. For a refund out of a return request,
  // only the items on that request go back on the shelf (previously
  // every line was restocked and the payment marked fully refunded,
  // whatever the customer actually sent back); a partial return marks
  // the payment partially_refunded instead.
  let itemSummary = "";
  const updated = await db.$transaction(async (tx) => {
    const fresh = await tx.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!fresh) throw new AuthError("VALIDATION", "Order not found.");
    itemSummary = fresh.items
      .map((item) => `${item.qty} × ${item.productName} (${item.variantLabel})`)
      .join("\n");
    const freshFrom = fresh.status as OrderStatusValue;
    const freshRule = opts.isCorrection
      ? findStepBackTransition(freshFrom, to as OrderStatusValue)
      : findTransition(freshFrom, to as OrderStatusValue, opts.actorKind);
    if (!freshRule) {
      throw new AuthError(
        "VALIDATION",
        `An order cannot move from ${freshFrom} to ${to}.`,
      );
    }

    let refundItems = fresh.items;
    let refundPaymentStatus = "refunded";
    if (to === "refunded" && freshFrom === "return_requested") {
      const request = await tx.returnRequest.findFirst({
        where: { orderId, status: "pending" },
        orderBy: { createdAt: "desc" },
      });
      if (request && request.itemIds.length > 0) {
        refundItems = fresh.items.filter((item) =>
          request.itemIds.includes(item.id),
        );
        refundPaymentStatus =
          refundItems.length === fresh.items.length
            ? "refunded"
            : "partially_refunded";
      }
    }

    const data: Record<string, unknown> = { status: to };
    if (to === "shipped") {
      data.courier = opts.courier?.trim();
      data.tracking = opts.tracking?.trim();
    }
    if (to === "delivered" && fresh.paymentMethod === "cod" && fresh.paymentStatus === "unpaid") {
      data.paymentStatus = "cod_collected";
    }
    if (to === "refunded") {
      data.paymentStatus = refundPaymentStatus;
    }

    const guard = await tx.order.updateMany({
      where: { id: orderId, status: freshFrom },
      data,
    });
    if (guard.count !== 1) {
      throw new AuthError(
        "VALIDATION",
        "This order was just changed by someone else. Reload and try again.",
      );
    }
    await tx.orderEvent.create({
      data: {
        orderId,
        actorId: opts.actorId,
        fromStatus: freshFrom,
        toStatus: to,
        // The correction marker lives in the note so it shows in the
        // order history on the admin page, not only in the audit log.
        note: opts.isCorrection
          ? `Correction: stepped back from ${ORDER_STATUS_LABELS[freshFrom]} to ${ORDER_STATUS_LABELS[to as OrderStatusValue]}.${opts.note?.trim() ? ` ${opts.note.trim()}` : ""}`
          : opts.note?.trim() || null,
      },
    });

    if (to === "canceled") {
      for (const item of fresh.items) {
        if (item.variantId) {
          await adjustStockTx(tx, item.variantId, item.qty, "release", opts.actorId, `Order ${formatPublicOrderId(fresh)} canceled`);
        }
      }
    }
    if (to === "refunded" && freshFrom === "return_requested") {
      // Returned goods go back on the shelf (FR-ORD-8/9, final slice).
      for (const item of refundItems) {
        if (item.variantId) {
          await adjustStockTx(tx, item.variantId, item.qty, "return", opts.actorId, `Order ${formatPublicOrderId(fresh)} returned and refunded`);
        }
      }
    }
    return tx.order.findUniqueOrThrow({ where: { id: orderId } });
  });
  await logAudit({
    actorId: opts.actorId,
    action: "order.transition",
    entity: "order",
    entityId: orderId,
    oldValue: { status: from },
    newValue: opts.isCorrection ? { status: to, correction: true } : { status: to },
  });
  // A step-back correction is internal only: no customer email and
  // no team notification, so a mistaken status can be fixed quietly.
  if (!opts.isCorrection) {
  // Notification emails (FR-NTF-1, audit MAJ-19; matrix extended by
  // the owner, 2026-12-08). Everything below is sent AFTER the
  // transition commits; a mail failure is logged and never rolls
  // the transition back.
  const emailData: OrderEmailData = {
    publicId: formatPublicOrderId(updated),
    totalFormatted: formatPKR(updated.totalPaisa),
    itemSummary,
    customerName: updated.customerName,
    courier: updated.courier,
    tracking: updated.tracking,
  };
  // Team notifications: a new order (at placement, above), a
  // cancellation whoever canceled it (the copy says truthfully who
  // did), a customer return request, and a refund being issued.
  // Routine processing steps (confirmed, packed, shipped, delivered)
  // do not notify the team.
  if (to === "canceled") {
    await notifyAdmins("sendAdminOrderCanceled", {
      ...emailData,
      canceledBy: opts.actorKind === "customer" ? "customer" : "team",
    });
  } else if (to === "return_requested" && opts.actorKind === "customer") {
    await notifyAdmins("sendAdminReturnRequested", emailData);
  } else if (to === "refunded") {
    await notifyAdmins("sendAdminRefundIssued", emailData);
  }
  // The customer hears about EVERY status change, exactly one email
  // per change. A declined return moves the order back to delivered
  // but sends the dedicated declined notice instead (the override is
  // set by resolveReturnRequest).
  const customerEmail = updated.customerEmail;
  if (customerEmail) {
    try {
      switch (to) {
        case "confirmed":
          await mailer.sendOrderConfirmed(customerEmail, emailData);
          break;
        case "packed":
          await mailer.sendOrderPacked(customerEmail, emailData);
          break;
        case "shipped":
          await mailer.sendOrderShipped(customerEmail, emailData);
          break;
        case "delivered":
          if (opts.customerNotice === "return-declined") {
            await mailer.sendOrderReturnDeclined(customerEmail, emailData);
          } else {
            await mailer.sendOrderDelivered(customerEmail, emailData);
          }
          break;
        case "canceled":
          await mailer.sendOrderCanceled(customerEmail, emailData);
          break;
        case "return_requested":
          await mailer.sendOrderReturnRequested(customerEmail, emailData);
          break;
        case "refunded":
          await mailer.sendOrderRefunded(customerEmail, emailData);
          break;
        default:
          break;
      }
    } catch (error) {
      console.error(
        `[orders] ${to} email for order ${updated.id} failed`,
        error,
      );
    }
  }
  }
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

/* --------------------------- return requests --------------------------- */

import type { ReturnRequest } from "@prisma/client";
import { saveCustomerPhoto } from "@/server/photos";

export type { ReturnRequest };

/** The newest return request for an order, if any. */
export async function getLatestReturnRequest(
  orderId: string,
): Promise<ReturnRequest | null> {
  const db = getDb();
  if (!db) return null;
  return db.returnRequest.findFirst({
    where: { orderId },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Customer return request (FR-ORD-8): items, a reason and an optional
 * photo, recorded on a ReturnRequest row; the order itself moves to
 * return_requested through transitionOrder (which enforces the return
 * window). One open request per order.
 */
export async function createReturnRequest(
  userId: string,
  orderId: string,
  input: { reason: string; itemIds: string[]; photo: File | null },
): Promise<ReturnRequest> {
  const db = requireDb();
  const reason = input.reason.trim();
  if (reason.length < 3) {
    throw new AuthError("VALIDATION", "Tell us why you are returning this order.");
  }
  const order = await db.order.findFirst({
    where: { id: orderId, userId },
    include: { items: true },
  });
  if (!order) throw new AuthError("VALIDATION", "Order not found.");
  const open = await db.returnRequest.findFirst({
    where: { orderId, status: "pending" },
  });
  if (open) {
    throw new AuthError("VALIDATION", "A return request is already open for this order.");
  }
  const validItemIds = input.itemIds.filter((id) =>
    order.items.some((item) => item.id === id),
  );
  // Audit MAJ-06: validate EVERYTHING before creating anything. The
  // old order (photo + row first, eligibility inside the transition)
  // meant a rejected transition left a pending row behind forever,
  // and its "already open" guard then blocked every future return
  // for the order. Zero-item requests are rejected too.
  if (validItemIds.length === 0) {
    throw new AuthError("VALIDATION", "Choose at least one item to return.");
  }
  if (order.status !== "delivered") {
    throw new AuthError("VALIDATION", "Only delivered orders can be returned.");
  }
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
  const photoUrl = input.photo
    ? await saveCustomerPhoto(input.photo, "returns")
    : null;
  const request = await db.returnRequest.create({
    data: {
      orderId,
      userId,
      reason,
      itemIds: validItemIds,
      photoUrl,
    },
  });
  try {
    await transitionOrder(orderId, "return_requested", {
      actorId: userId,
      actorKind: "customer",
      note: reason,
    });
  } catch (error) {
    // Belt and braces: never leave an orphaned pending request behind.
    await db.returnRequest
      .delete({ where: { id: request.id } })
      .catch(() => undefined);
    throw error;
  }
  return request;
}

/**
 * Staff resolution (FR-ORD-8/9): refund moves the order to refunded
 * (transitionOrder restocks the returned items and marks the payment
 * refunded; COD refunds are recorded manually by staff with a
 * reference in the note), decline returns it to delivered.
 */
export async function resolveReturnRequest(
  actorId: string,
  requestId: string,
  decision: "refunded" | "declined",
  note?: string,
): Promise<ReturnRequest> {
  const db = requireDb();
  const request = await db.returnRequest.findUnique({ where: { id: requestId } });
  if (!request || request.status !== "pending") {
    throw new AuthError("VALIDATION", "This return request is not open.");
  }
  await transitionOrder(request.orderId, decision === "refunded" ? "refunded" : "delivered", {
    actorId,
    actorKind: "staff",
    note: note?.trim() || (decision === "refunded" ? "Return approved and refunded." : "Return declined."),
    // A decline moves the order back to delivered, but the customer
    // gets the dedicated declined notice, not the delivered email.
    customerNotice: decision === "declined" ? "return-declined" : undefined,
  });
  const updated = await db.returnRequest.update({
    where: { id: requestId },
    data: { status: decision, resolvedAt: new Date(), resolvedBy: actorId },
  });
  await logAudit({
    actorId,
    action: `return.${decision}`,
    entity: "return_request",
    entityId: requestId,
    newValue: { orderId: request.orderId },
  });
  return updated;
}

/* -------------------------------- queries ------------------------------ */

export async function listOrdersForUser(userId: string): Promise<OrderWithItems[]> {
  const db = getDb();
  if (!db) return [];
  return db.order.findMany({
    where: { userId },
    include: { items: true, events: { orderBy: { createdAt: "asc" } } },
    orderBy: { createdAt: "desc" },
    take: 100,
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
    const searched = parseOrderNumberSearch(term);
    where.OR = searched
      ? [
          searched.kind === "publicId"
            ? { publicId: searched.publicId }
            : { internalNumber: searched.internalNumber },
        ]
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
