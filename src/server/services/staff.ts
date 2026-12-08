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
 * Used by the /admin/staff and /admin/customers Server Actions, which
 * guard every call with `requirePermission(actor, "staff.manage")`.
 * Every mutation is audit-logged here. Suspending or deactivating
 * takes effect on the target's next request because session
 * validation checks user status every time (see session.ts).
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

  const permissions = await guardDelegatedFlags(
    actorId,
    sanitizePermissions(input.permissions),
  );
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

/**
 * Least-privilege guard on delegation (penetration test 2026-12-03):
 * `staff.manage` is the one flag that can mint and empower other
 * staff accounts, so letting a staff holder pass it on would let one
 * compromised staff account replicate itself without limit. Only a
 * Super Admin may grant it; for any other actor it is stripped from
 * the requested flags.
 */
async function guardDelegatedFlags(
  actorId: string,
  flags: PermissionFlags,
): Promise<PermissionFlags> {
  if (!flags["staff.manage"]) return flags;
  const db = requireDb();
  const actor = await db.user.findUnique({ where: { id: actorId } });
  if (actor?.role === "super_admin") return flags;
  return { ...flags, "staff.manage": false };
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
  // Target protection (QA pass 2026-11-29): a staff manager must not
  // be able to suspend or deactivate the Super Admin (that would lock
  // the owner out of their own store), and nobody changes their own
  // status. Only a Super Admin may change a Super Admin's status.
  if (userId === actorId) {
    throw new AuthError("VALIDATION", "You cannot change your own account status.");
  }
  if (before.role !== "staff") {
    // Security hardening (penetration test 2026-12-03): this service
    // manages STAFF accounts. The status action takes any userId, and
    // without this check a staff member holding staff.manage could
    // suspend or deactivate CUSTOMER accounts with a crafted call
    // (proven live). Customer accounts are the Super Admin's alone to
    // touch, exactly like Super Admin accounts.
    const actor = await db.user.findUnique({ where: { id: actorId } });
    if (actor?.role !== "super_admin") {
      throw new AuthError(
        "FORBIDDEN",
        before.role === "super_admin"
          ? "Only a Super Admin can change a Super Admin account."
          : "Only a Super Admin can change a customer account.",
      );
    }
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

/** Customer accounts for the admin Customers page. [] without a DB. */
export async function listCustomers(): Promise<User[]> {
  const db = getDb();
  if (!db) {
    return [];
  }
  try {
    return await db.user.findMany({
      where: { role: "customer" },
      orderBy: { createdAt: "asc" },
    });
  } catch {
    return [];
  }
}

/**
 * Permanently delete an account, staff or customer (owner request,
 * 2026-12-08): the row is removed, so the email is free to register
 * again as a brand new customer and a login attempt with it reads as
 * "no account", exactly like an address that was never registered.
 *
 * Hard deletion is a Super Admin power only: holding `staff.manage`
 * can create, suspend and re-permission accounts, but erasing one is
 * irreversible, so the bar is higher. A Super Admin account can never
 * be deleted this way, nobody can delete themself, and an account
 * with orders is refused — order history must keep its owner (staff
 * accounts are deactivated instead; customers simply cannot be
 * deleted while orders exist). The deletion is audit-logged BEFORE
 * the row goes (the entry survives: its actor reference is the
 * deleting admin, and the target is kept as a plain snapshot);
 * sessions, auth tokens and addresses cascade away with the row.
 */
export async function deleteAccount(
  actorId: string,
  userId: string,
): Promise<User> {
  const db = requireDb();
  const actor = await db.user.findUnique({ where: { id: actorId } });
  if (!actor || actor.role !== "super_admin") {
    throw new AuthError(
      "FORBIDDEN",
      "Only a Super Admin can delete an account.",
    );
  }
  if (userId === actorId) {
    throw new AuthError(
      "VALIDATION",
      "You cannot delete your own account.",
    );
  }
  const target = await db.user.findUnique({ where: { id: userId } });
  if (!target) {
    throw new AuthError("VALIDATION", "Account not found.");
  }
  if (target.role === "super_admin") {
    throw new AuthError(
      "FORBIDDEN",
      "A Super Admin account cannot be deleted.",
    );
  }
  const orderCount = await db.order.count({ where: { userId } });
  if (orderCount > 0) {
    throw new AuthError(
      "VALIDATION",
      target.role === "customer"
        ? "This account has orders and cannot be deleted."
        : "This account has orders and cannot be deleted. Deactivate it instead.",
    );
  }
  await logAudit({
    actorId,
    action: "user.delete",
    entity: "user",
    entityId: userId,
    oldValue: {
      email: target.email,
      name: target.name,
      role: target.role,
      status: target.status,
    },
  });
  await db.user.delete({ where: { id: userId } });
  return target;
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
  // Permission flags only mean anything on staff accounts (QA pass
  // 2026-11-29): a Super Admin holds every permission implicitly and
  // a customer holds none, so writing flags onto either is confusing
  // at best. Refuse both.
  if (before.role !== "staff") {
    throw new AuthError(
      "VALIDATION",
      "Permissions can only be set on staff accounts.",
    );
  }
  const permissions = await guardDelegatedFlags(actorId, sanitizePermissions(flags));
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
