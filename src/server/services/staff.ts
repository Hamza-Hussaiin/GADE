import type { User, UserStatus } from "@prisma/client";
import { getDb } from "@/server/db";
import { hashPassword } from "@/server/auth/password";
import { logAudit } from "@/server/auth/audit";
import {
  AuthError,
  sanitizePermissions,
  type PermissionFlags,
} from "@/server/auth/permissions";
import type { StaffCreateInput } from "@/server/auth/validation";

/**
 * Staff management service (M1, TRACK.md Super Admin flow step 4).
 *
 * Used only by the /admin/staff Server Actions, which guard every call
 * with `requirePermission(actor, "staff.manage")`. Every mutation is
 * audit-logged here. Suspending or deactivating takes effect on the
 * target's next request because session validation checks user status
 * every time (see session.ts).
 */

function requireDb() {
  const db = getDb();
  if (!db) {
    throw new AuthError(
      "UNAVAILABLE",
      "Staff management is unavailable until a database is connected.",
    );
  }
  return db;
}

/** Staff and Super Admin accounts for the admin list. [] without a DB. */
export async function listStaff(): Promise<User[]> {
  const db = getDb();
  if (!db) {
    return [];
  }
  try {
    return await db.user.findMany({
      where: { role: { in: ["staff", "super_admin"] } },
      orderBy: { createdAt: "asc" },
    });
  } catch {
    return [];
  }
}

/**
 * Create a staff account with an initial password. The account is
 * created with `mustChangePassword`, so the staff member must set their
 * own password on first login before reaching any admin page
 * (TRACK.md staff flow, steps 1-2).
 */
export async function createStaff(
  actorId: string,
  input: StaffCreateInput,
): Promise<User> {
  const db = requireDb();
  const email = input.email.toLowerCase();

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    throw new AuthError(
      "EMAIL_TAKEN",
      "An account with this email already exists.",
    );
  }

  const permissions = sanitizePermissions(input.permissions);
  const user = await db.user.create({
    data: {
      name: input.name,
      email,
      passwordHash: await hashPassword(input.password),
      role: "staff",
      status: "active",
      mustChangePassword: true,
      permissions: permissions as object,
    },
  });

  await logAudit({
    actorId,
    action: "staff.create",
    entity: "user",
    entityId: user.id,
    newValue: { email: user.email, role: user.role, permissions },
  });
  return user;
}

/** Suspend, reactivate or deactivate an account. Audit-logged. */
export async function setStaffStatus(
  actorId: string,
  userId: string,
  status: UserStatus,
): Promise<User> {
  const db = requireDb();
  const before = await db.user.findUnique({ where: { id: userId } });
  if (!before) {
    throw new AuthError("VALIDATION", "Account not found.");
  }
  const user = await db.user.update({
    where: { id: userId },
    data: { status },
  });
  await logAudit({
    actorId,
    action: "staff.status",
    entity: "user",
    entityId: userId,
    oldValue: { status: before.status },
    newValue: { status },
  });
  return user;
}

/** Replace a staff account's permission flags. Audit-logged. */
export async function setStaffPermissions(
  actorId: string,
  userId: string,
  flags: PermissionFlags,
): Promise<User> {
  const db = requireDb();
  const before = await db.user.findUnique({ where: { id: userId } });
  if (!before) {
    throw new AuthError("VALIDATION", "Account not found.");
  }
  const permissions = sanitizePermissions(flags);
  const user = await db.user.update({
    where: { id: userId },
    data: { permissions: permissions as object },
  });
  await logAudit({
    actorId,
    action: "staff.permissions",
    entity: "user",
    entityId: userId,
    oldValue: { permissions: sanitizePermissions(before.permissions) },
    newValue: { permissions },
  });
  return user;
}
