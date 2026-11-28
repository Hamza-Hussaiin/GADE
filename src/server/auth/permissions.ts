import type { Role, UserStatus } from "@prisma/client";

/**
 * RBAC (M1, FR-AUTH-5..8, TRACK.md staff / Super Admin flows).
 *
 * Every admin server action, route handler and admin page must guard
 * with `requirePermission(...)` / `requireRole(...)` (AGENTS.md). Rules:
 *
 * - `super_admin` holds EVERY permission, implicitly and non-delegably
 *   (analytics and the audit log are Super Admin only in practice
 *   because staff flags for them default off and the pages also check
 *   the role where the PRD requires it).
 * - `customer` holds NO admin permissions.
 * - `staff` permissions are per-account flags stored on
 *   `User.permissions` (Json). Flags that are absent fall back to
 *   STAFF_DEFAULT_PERMISSIONS: `orders.view` and `orders.process` on,
 *   everything else off (TRACK.md staff flow, step 3).
 */

export const PERMISSIONS = [
  "brand.manage",
  "staff.manage",
  "audit.view",
  "analytics.view",
  "orders.view",
  "orders.process",
  "orders.cancel",
  "orders.refund",
  "catalog.manage",
  "categories.manage",
  "inventory.manage",
  "reviews.moderate",
  "settings.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** Permission flags for a staff account: permission name -> granted. */
export type PermissionFlags = Partial<Record<Permission, boolean>>;

/** TRACK.md staff flow step 3: defaults applied when a flag is unset. */
export const STAFF_DEFAULT_PERMISSIONS: Readonly<Record<Permission, boolean>> =
  {
    "brand.manage": false,
    "staff.manage": false,
    "audit.view": false,
    "analytics.view": false,
    "orders.view": true,
    "orders.process": true,
    "orders.cancel": false,
    "orders.refund": false,
    "catalog.manage": false,
    "categories.manage": false,
    "inventory.manage": false,
    "reviews.moderate": false,
    "settings.manage": false,
  };

export function isPermission(value: unknown): value is Permission {
  return (
    typeof value === "string" &&
    (PERMISSIONS as readonly string[]).includes(value)
  );
}

/**
 * Keep only known permission keys with boolean values from untrusted
 * input (a `User.permissions` Json value or form data). Pure.
 */
export function sanitizePermissions(input: unknown): PermissionFlags {
  if (typeof input !== "object" || input === null) {
    return {};
  }
  const flags: PermissionFlags = {};
  for (const [key, value] of Object.entries(input)) {
    if (isPermission(key) && typeof value === "boolean") {
      flags[key] = value;
    }
  }
  return flags;
}

/** The minimal user shape the permission rules need. */
export interface PermissionSubject {
  role: Role;
  status: UserStatus;
  /** Raw `User.permissions` Json value (staff flags). */
  permissions?: unknown;
}

/**
 * Resolve the full effective permission set for a user. Pure.
 * Suspended/deactivated users are handled by session validation (their
 * sessions are rejected before any of this runs); this function is only
 * about role + flags.
 */
export function resolvePermissions(
  user: PermissionSubject,
): Record<Permission, boolean> {
  const resolved = {} as Record<Permission, boolean>;
  if (user.role === "super_admin") {
    for (const permission of PERMISSIONS) resolved[permission] = true;
    return resolved;
  }
  if (user.role === "customer") {
    for (const permission of PERMISSIONS) resolved[permission] = false;
    return resolved;
  }
  const flags = sanitizePermissions(user.permissions);
  for (const permission of PERMISSIONS) {
    resolved[permission] = flags[permission] ?? STAFF_DEFAULT_PERMISSIONS[permission];
  }
  return resolved;
}

/** True when the user effectively holds the permission. Pure. */
export function hasPermission(
  user: PermissionSubject,
  permission: Permission,
): boolean {
  return resolvePermissions(user)[permission];
}

export type AuthErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "INVALID_CREDENTIALS"
  | "VALIDATION"
  | "EMAIL_TAKEN"
  | "UNAVAILABLE";

/** Error thrown by the auth guards and the auth service. */
export class AuthError extends Error {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = "AuthError";
    this.code = code;
  }
}

/**
 * Guard: returns the user when they hold the permission, otherwise
 * throws AuthError — UNAUTHENTICATED when there is no user at all,
 * FORBIDDEN when there is one without the permission.
 */
export function requirePermission<T extends PermissionSubject>(
  user: T | null | undefined,
  permission: Permission,
): T {
  if (!user) {
    throw new AuthError("UNAUTHENTICATED", "You must be signed in.");
  }
  if (!hasPermission(user, permission)) {
    throw new AuthError(
      "FORBIDDEN",
      `Missing required permission: ${permission}.`,
    );
  }
  return user;
}

/** Guard: like requirePermission, but checks the account role. */
export function requireRole<T extends PermissionSubject>(
  user: T | null | undefined,
  roles: readonly Role[],
): T {
  if (!user) {
    throw new AuthError("UNAUTHENTICATED", "You must be signed in.");
  }
  if (!roles.includes(user.role)) {
    throw new AuthError("FORBIDDEN", "Your account does not have access.");
  }
  return user;
}
