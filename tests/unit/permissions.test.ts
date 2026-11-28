import { describe, expect, it } from "vitest";
import {
  AuthError,
  PERMISSIONS,
  STAFF_DEFAULT_PERMISSIONS,
  hasPermission,
  requirePermission,
  requireRole,
  resolvePermissions,
  sanitizePermissions,
  type PermissionSubject,
} from "@/server/auth/permissions";

const superAdmin: PermissionSubject = {
  role: "super_admin",
  status: "active",
  permissions: null,
};
const customer: PermissionSubject = {
  role: "customer",
  status: "active",
  permissions: null,
};
const staffNoFlags: PermissionSubject = {
  role: "staff",
  status: "active",
  permissions: null,
};

describe("resolvePermissions", () => {
  it("gives the Super Admin every permission", () => {
    const resolved = resolvePermissions(superAdmin);
    for (const permission of PERMISSIONS) {
      expect(resolved[permission]).toBe(true);
    }
  });

  it("gives customers no admin permissions", () => {
    const resolved = resolvePermissions(customer);
    for (const permission of PERMISSIONS) {
      expect(resolved[permission]).toBe(false);
    }
  });

  it("applies the TRACK.md staff defaults when no flags are stored", () => {
    const resolved = resolvePermissions(staffNoFlags);
    // Defaults ON per TRACK.md staff flow step 3.
    expect(resolved["orders.view"]).toBe(true);
    expect(resolved["orders.process"]).toBe(true);
    // Everything else OFF.
    expect(resolved["orders.cancel"]).toBe(false);
    expect(resolved["orders.refund"]).toBe(false);
    expect(resolved["brand.manage"]).toBe(false);
    expect(resolved["staff.manage"]).toBe(false);
    expect(resolved["audit.view"]).toBe(false);
    expect(resolved["analytics.view"]).toBe(false);
    expect(resolved["catalog.manage"]).toBe(false);
    expect(resolved["categories.manage"]).toBe(false);
    expect(resolved["inventory.manage"]).toBe(false);
    expect(resolved["reviews.moderate"]).toBe(false);
    expect(resolved["settings.manage"]).toBe(false);
    expect(STAFF_DEFAULT_PERMISSIONS["orders.view"]).toBe(true);
  });

  it("lets stored staff flags override the defaults both ways", () => {
    const resolved = resolvePermissions({
      role: "staff",
      status: "active",
      permissions: { "orders.cancel": true, "orders.view": false },
    });
    expect(resolved["orders.cancel"]).toBe(true);
    expect(resolved["orders.view"]).toBe(false);
    // Untouched flags still fall back to the defaults.
    expect(resolved["orders.process"]).toBe(true);
    expect(resolved["orders.refund"]).toBe(false);
  });
});

describe("sanitizePermissions", () => {
  it("keeps only known permissions with boolean values", () => {
    expect(
      sanitizePermissions({
        "orders.view": true,
        "orders.cancel": "yes",
        "unknown.permission": true,
        "brand.manage": false,
      }),
    ).toEqual({ "orders.view": true, "brand.manage": false });
  });

  it("returns no flags for non-object input", () => {
    expect(sanitizePermissions(null)).toEqual({});
    expect(sanitizePermissions("orders.view")).toEqual({});
    expect(sanitizePermissions(42)).toEqual({});
  });
});

describe("requirePermission / requireRole", () => {
  it("throws UNAUTHENTICATED when there is no user", () => {
    expect(() => requirePermission(null, "orders.view")).toThrowError(
      expect.objectContaining({ code: "UNAUTHENTICATED" }),
    );
    expect(() => requireRole(undefined, ["staff"])).toThrowError(
      expect.objectContaining({ code: "UNAUTHENTICATED" }),
    );
  });

  it("throws FORBIDDEN when the user lacks the permission or role", () => {
    expect(() => requirePermission(customer, "brand.manage")).toThrowError(
      expect.objectContaining({ code: "FORBIDDEN" }),
    );
    expect(() =>
      requirePermission(staffNoFlags, "staff.manage"),
    ).toThrowError(expect.objectContaining({ code: "FORBIDDEN" }));
    expect(() => requireRole(customer, ["staff", "super_admin"])).toThrowError(
      expect.objectContaining({ code: "FORBIDDEN" }),
    );
  });

  it("returns the user when the guard passes", () => {
    expect(requirePermission(superAdmin, "audit.view")).toBe(superAdmin);
    expect(requirePermission(staffNoFlags, "orders.process")).toBe(
      staffNoFlags,
    );
    expect(requireRole(staffNoFlags, ["staff", "super_admin"])).toBe(
      staffNoFlags,
    );
  });

  it("throws an AuthError (an Error subclass) with a stable code", () => {
    try {
      requirePermission(customer, "settings.manage");
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(AuthError);
      expect(error).toBeInstanceOf(Error);
      expect((error as AuthError).code).toBe("FORBIDDEN");
    }
  });

  it("hasPermission mirrors resolvePermissions", () => {
    expect(hasPermission(superAdmin, "analytics.view")).toBe(true);
    expect(hasPermission(customer, "orders.view")).toBe(false);
    expect(hasPermission(staffNoFlags, "orders.view")).toBe(true);
    expect(hasPermission(staffNoFlags, "orders.refund")).toBe(false);
  });
});
