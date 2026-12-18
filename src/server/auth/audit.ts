import { getDb } from "@/server/db";

/**
 * Audit log (M1, TRACK.md Super Admin flow step 8).
 *
 * Every sensitive mutation — brand settings, staff accounts, permission
 * flags, settings — calls `logAudit` with who did it, what happened, and
 * the old and new values. Writes go through the lazy database handle:
 * without a database (or on any write failure) this is a silent no-op,
 * so audit logging can never break the action it records.
 */

export interface AuditEntry {
  /** Acting user's id; null for system/anonymous events. */
  actorId?: string | null;
  /** Verb phrase, e.g. "staff.create", "brand.logo.upload". */
  action: string;
  /** Entity kind, e.g. "user", "brand", "site_setting". */
  entity: string;
  entityId?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
}

export async function logAudit(entry: AuditEntry): Promise<void> {
  const db = getDb();
  if (!db) {
    return;
  }
  try {
    await db.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        // Prisma Json fields: undefined means "not provided".
        oldValue: (entry.oldValue ?? undefined) as object | undefined,
        newValue: (entry.newValue ?? undefined) as object | undefined,
      },
    });
  } catch {
    // Silent by design — see module comment.
  }
}

export interface AuditLogRow {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  oldValue: unknown;
  newValue: unknown;
  createdAt: Date;
}

/**
 * Readable names for audit entities (admin polish, 2026-12-19), so
 * the audit page can show "GADE-7K4P9X" or a product name instead of
 * a raw record id. Batched per entity kind; ids that no longer
 * resolve (deleted records) are simply absent from the map and the
 * page falls back to a shortened id.
 */
export async function resolveAuditEntityLabels(
  entries: Array<{ entity: string; entityId: string | null }>,
): Promise<Map<string, string>> {
  const labels = new Map<string, string>();
  const db = getDb();
  if (!db) {
    return labels;
  }
  const idsByEntity = new Map<string, Set<string>>();
  for (const entry of entries) {
    if (!entry.entityId) continue;
    const set = idsByEntity.get(entry.entity) ?? new Set<string>();
    set.add(entry.entityId);
    idsByEntity.set(entry.entity, set);
  }
  const ids = (entity: string) => [...(idsByEntity.get(entity) ?? [])];

  try {
    const [orders, users, products, variants, categories, reviews, zones, pages] =
      await Promise.all([
        ids("order").length
          ? db.order.findMany({
              where: { id: { in: ids("order") } },
              select: { id: true, publicId: true, internalNumber: true },
            })
          : [],
        ids("user").length
          ? db.user.findMany({
              where: { id: { in: ids("user") } },
              select: { id: true, name: true, email: true },
            })
          : [],
        ids("product").length
          ? db.product.findMany({
              where: { id: { in: ids("product") } },
              select: { id: true, name: true },
            })
          : [],
        ids("product_variant").length
          ? db.productVariant.findMany({
              where: { id: { in: ids("product_variant") } },
              select: {
                id: true,
                sku: true,
                product: { select: { name: true } },
              },
            })
          : [],
        ids("category").length
          ? db.category.findMany({
              where: { id: { in: ids("category") } },
              select: { id: true, name: true },
            })
          : [],
        ids("review").length
          ? db.review.findMany({
              where: { id: { in: ids("review") } },
              select: {
                id: true,
                rating: true,
                product: { select: { name: true } },
              },
            })
          : [],
        ids("shipping_zone").length
          ? db.shippingZone.findMany({
              where: { id: { in: ids("shipping_zone") } },
              select: { id: true, name: true },
            })
          : [],
        ids("page").length
          ? db.pageContent.findMany({
              where: { slug: { in: ids("page") } },
              select: { slug: true, title: true },
            })
          : [],
      ]);

    for (const order of orders) {
      const publicId =
        order.publicId ??
        `GADE-${String(order.internalNumber).padStart(6, "0")}`;
      labels.set(
        `order:${order.id}`,
        `${publicId} · Internal ${String(order.internalNumber).padStart(6, "0")}`,
      );
    }
    for (const user of users) {
      labels.set(`user:${user.id}`, `${user.name} · ${user.email}`);
    }
    for (const product of products) {
      labels.set(`product:${product.id}`, product.name);
    }
    for (const variant of variants) {
      labels.set(
        `product_variant:${variant.id}`,
        `${variant.product.name} · ${variant.sku}`,
      );
    }
    for (const category of categories) {
      labels.set(`category:${category.id}`, category.name);
    }
    for (const review of reviews) {
      labels.set(
        `review:${review.id}`,
        `${review.rating} star review of ${review.product.name}`,
      );
    }
    for (const zone of zones) {
      labels.set(`shipping_zone:${zone.id}`, zone.name);
    }
    for (const page of pages) {
      labels.set(`page:${page.slug}`, page.title);
    }
  } catch {
    // Labels are decoration; the page still works without them.
  }
  return labels;
}

/** Latest audit entries for the Super Admin audit page. [] without a DB. */
export async function listAuditEntries(limit = 100): Promise<AuditLogRow[]> {
  const db = getDb();
  if (!db) {
    return [];
  }
  try {
    const rows = await db.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
      include: { actor: { select: { email: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      actorId: row.actorId,
      actorEmail: row.actor?.email ?? null,
      action: row.action,
      entity: row.entity,
      entityId: row.entityId,
      oldValue: row.oldValue ?? null,
      newValue: row.newValue ?? null,
      createdAt: row.createdAt,
    }));
  } catch {
    return [];
  }
}
