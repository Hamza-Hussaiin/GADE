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
