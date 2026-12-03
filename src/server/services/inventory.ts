import type { Prisma, StockMovement, StockMovementReason } from "@prisma/client";
import { getDb } from "@/server/db";
import { AuthError } from "@/server/auth/permissions";
import { logAudit } from "@/server/auth/audit";

/**
 * Inventory service (M2) — the ONLY way stock changes.
 *
 * Every change to `ProductVariant.stock` goes through `adjustStock`,
 * which in ONE transaction writes the StockMovement ledger row and
 * updates the variant, so the ledger always sums to the variant's
 * stock. Results below zero are rejected: stock can never go negative
 * through this service (order-time atomic deduction in M4 builds on
 * the same rule).
 */

export type { StockMovementReason };

/** Sum a variant's movement deltas — the ledger truth. Pure. */
export function computeStock(
  movements: ReadonlyArray<{ delta: number }>,
): number {
  return movements.reduce((sum, movement) => sum + movement.delta, 0);
}

/**
 * The stock after applying `delta` to `current`. Pure — throws
 * AuthError(VALIDATION) when the result would be negative, so the
 * rule is unit-testable without a database.
 */
export function applyStockDelta(current: number, delta: number): number {
  const next = current + delta;
  if (next < 0) {
    throw new AuthError(
      "VALIDATION",
      `Stock cannot go below zero (current ${current}, change ${delta}).`,
    );
  }
  return next;
}

function requireDb() {
  const db = getDb();
  if (!db) {
    throw new AuthError(
      "UNAVAILABLE",
      "Inventory is unavailable until a database is connected.",
    );
  }
  return db;
}

/**
 * Adjust a variant's stock by `delta` (may be negative) and record
 * the movement. Returns the new stock level. Audit-logged when an
 * actor is supplied (admin adjustments); order-driven changes pass
 * the acting user or null and are covered by the order's own audit
 * trail in M4.
 */
/**
 * The transactional core of adjustStock, for callers that must change
 * stock atomically with other writes (order placement, transitions).
 *
 * Audit MAJ-01: the decrement is a single conditional UPDATE
 * (`stock >= -delta` in the WHERE, `stock + delta` in the SET), so two
 * concurrent decrements cannot both pass against the last unit — the
 * old read-compute-write sequence let both read the same stock and
 * oversell, desynchronising the ledger from the variant row.
 */
export async function adjustStockTx(
  tx: Prisma.TransactionClient,
  variantId: string,
  delta: number,
  reason: StockMovementReason,
  actorId: string | null,
  note?: string,
): Promise<number> {
  if (!Number.isInteger(delta) || delta === 0) {
    throw new AuthError("VALIDATION", "Stock change must be a non-zero whole number.");
  }
  const updated = await tx.productVariant.updateMany({
    where:
      delta < 0
        ? { id: variantId, stock: { gte: -delta } }
        : { id: variantId },
    data: { stock: { increment: delta } },
  });
  if (updated.count !== 1) {
    const variant = await tx.productVariant.findUnique({
      where: { id: variantId },
      select: { stock: true },
    });
    if (!variant) {
      throw new AuthError("VALIDATION", "Variant not found.");
    }
    // Reuse the pure rule for the canonical error message.
    applyStockDelta(variant.stock, delta);
    throw new AuthError("VALIDATION", "Insufficient stock.");
  }
  await tx.stockMovement.create({
    data: {
      variantId,
      delta,
      reason,
      note: note ?? null,
      actorId,
    },
  });
  const variant = await tx.productVariant.findUnique({
    where: { id: variantId },
    select: { stock: true },
  });
  return variant?.stock ?? 0;
}

/**
 * The delta that takes `current` stock to exactly `target`. Pure —
 * throws AuthError(VALIDATION) for a negative or non-integer target,
 * so the rule is unit-testable without a database. Zero is a valid
 * result (already at target) and callers treat it as a no-op.
 */
export function stockSetDelta(current: number, target: number): number {
  if (!Number.isInteger(target) || target < 0) {
    throw new AuthError(
      "VALIDATION",
      "Stock must be a whole number of zero or more.",
    );
  }
  return target - current;
}

/**
 * Set a variant's stock to an exact level (owner stocktake, 2026-12-03).
 * The admin pages used to offer only +/− deltas, so typing the number
 * of items on hand ADDED that many instead of setting the level. This
 * computes the delta from the current level inside one transaction
 * and records it as an "adjustment" movement noting the set, so the
 * ledger still sums to the variant's stock. Returns the new level
 * (the target, or the current level when it already matches).
 */
export async function setStock(
  variantId: string,
  target: number,
  actorId: string | null,
  note?: string,
): Promise<number> {
  const db = requireDb();
  const newStock = await db.$transaction(async (tx) => {
    const variant = await tx.productVariant.findUnique({
      where: { id: variantId },
      select: { stock: true },
    });
    if (!variant) {
      throw new AuthError("VALIDATION", "Variant not found.");
    }
    const delta = stockSetDelta(variant.stock, target);
    if (delta === 0) {
      return variant.stock;
    }
    return adjustStockTx(
      tx,
      variantId,
      delta,
      "adjustment",
      actorId,
      note ?? `Stock set to ${target} (was ${variant.stock})`,
    );
  });

  if (actorId) {
    await logAudit({
      actorId,
      action: "inventory.set",
      entity: "product_variant",
      entityId: variantId,
      newValue: { target, stock: newStock, note: note ?? null },
    });
  }
  return newStock;
}

export async function adjustStock(
  variantId: string,
  delta: number,
  reason: StockMovementReason,
  actorId: string | null,
  note?: string,
): Promise<number> {
  if (!Number.isInteger(delta) || delta === 0) {
    throw new AuthError("VALIDATION", "Stock change must be a non-zero whole number.");
  }
  const db = requireDb();

  const newStock = await db.$transaction(async (tx) =>
    adjustStockTx(tx, variantId, delta, reason, actorId, note),
  );

  if (actorId) {
    await logAudit({
      actorId,
      action: "inventory.adjust",
      entity: "product_variant",
      entityId: variantId,
      newValue: { delta, reason, note: note ?? null, stock: newStock },
    });
  }
  return newStock;
}

/** Movement history for one variant, newest first. [] without a DB. */
export async function getMovements(
  variantId: string,
  limit = 50,
): Promise<StockMovement[]> {
  const db = getDb();
  if (!db) {
    return [];
  }
  try {
    return await db.stockMovement.findMany({
      where: { variantId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  } catch {
    return [];
  }
}

export interface LowStockVariant {
  variantId: string;
  sku: string;
  size: string | null;
  colour: string | null;
  stock: number;
  productName: string;
  productSlug: string;
}

/** Active variants at or below the low-stock threshold (default 5). */
export async function lowStock(threshold = 5): Promise<LowStockVariant[]> {
  const db = getDb();
  if (!db) {
    return [];
  }
  try {
    const rows = await db.productVariant.findMany({
      where: { isActive: true, stock: { lte: threshold } },
      orderBy: [{ stock: "asc" }, { sku: "asc" }],
      include: {
        product: { select: { name: true, slug: true, isActive: true } },
      },
    });
    return rows
      .filter((row) => row.product.isActive)
      .map((row) => ({
        variantId: row.id,
        sku: row.sku,
        size: row.size,
        colour: row.colour,
        stock: row.stock,
        productName: row.product.name,
        productSlug: row.product.slug,
      }));
  } catch {
    return [];
  }
}
