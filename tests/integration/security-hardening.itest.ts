import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import { hashPassword } from "@/server/auth/password";
import { encryptSecret } from "@/server/auth/secret-box";
import { consumeAuthToken, createAuthToken } from "@/server/auth/tokens";
import { generateTotpSecret, totp } from "@/server/auth/totp";
import { verifySecondFactor } from "@/server/services/auth";
import { setStaffStatus } from "@/server/services/staff";

/**
 * Penetration test 2026-12-03 — integration coverage for the fixes
 * that live in the service layer:
 *
 * 1. The staff status guard: a staff member holding staff.manage
 *    could suspend CUSTOMER accounts with a crafted action call
 *    (proven live by request replay). Only a Super Admin may change
 *    a customer account now; staff targets still work.
 * 2. Single-use tokens are claimed atomically: two concurrent
 *    consumeAuthToken calls with the same token yield exactly one
 *    success.
 * 3. A TOTP code cannot be replayed by two concurrent verifications
 *    (the per-account row lock serialises them).
 */

function db() {
  const client = getDb();
  if (!client) throw new Error("Integration database is not configured.");
  return client;
}

let adminId: string;
let managerId: string;
let staffId: string;
let customerId: string;

beforeAll(async () => {
  const client = db();
  const admin = await client.user.findUnique({
    where: { email: "admin@gade.test" },
  });
  if (!admin) throw new Error("Seeded super admin is missing.");
  adminId = admin.id;
  const passwordHash = await hashPassword("SecurityTest123!");
  const manager = await client.user.create({
    data: {
      name: "Sec Manager",
      email: "sec-manager@gade.test",
      passwordHash,
      role: "staff",
      status: "active",
      permissions: { "staff.manage": true, "orders.view": true },
    },
  });
  managerId = manager.id;
  const staff = await client.user.create({
    data: {
      name: "Sec Plain Staff",
      email: "sec-plain@gade.test",
      passwordHash,
      role: "staff",
      status: "active",
      permissions: { "orders.view": true },
    },
  });
  staffId = staff.id;
  const customer = await client.user.create({
    data: {
      name: "Sec Target Customer",
      email: "sec-target@gade.test",
      passwordHash,
      role: "customer",
      status: "active",
    },
  });
  customerId = customer.id;
});

describe("staff status target guard", () => {
  it("refuses a staff manager changing a CUSTOMER account", async () => {
    await expect(
      setStaffStatus(managerId, customerId, "suspended"),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const after = await db().user.findUnique({ where: { id: customerId } });
    expect(after?.status).toBe("active");
  });

  it("still lets a staff manager change a STAFF account", async () => {
    const updated = await setStaffStatus(managerId, staffId, "suspended");
    expect(updated.status).toBe("suspended");
    await setStaffStatus(managerId, staffId, "active");
  });

  it("lets the Super Admin change a customer account", async () => {
    const updated = await setStaffStatus(adminId, customerId, "suspended");
    expect(updated.status).toBe("suspended");
    await setStaffStatus(adminId, customerId, "active");
  });

  it("strips staff.manage when a non-Super-Admin grants permissions", async () => {
    const { setStaffPermissions } = await import("@/server/services/staff");
    const updated = await setStaffPermissions(managerId, staffId, {
      "orders.view": true,
      "staff.manage": true,
    });
    const flags = (updated.permissions ?? {}) as Record<string, boolean>;
    expect(flags["orders.view"]).toBe(true);
    expect(flags["staff.manage"]).toBe(false);
  });
});

describe("single-use token claim", () => {
  it("lets exactly one of two concurrent consumers win", async () => {
    const raw = await createAuthToken(customerId, "password_reset");
    const results = await Promise.all([
      consumeAuthToken(raw, "password_reset"),
      consumeAuthToken(raw, "password_reset"),
    ]);
    expect(results.filter((r) => r === customerId)).toHaveLength(1);
    expect(results.filter((r) => r === null)).toHaveLength(1);
    await expect(consumeAuthToken(raw, "password_reset")).resolves.toBeNull();
  });
});

describe("TOTP replay under concurrency", () => {
  it("accepts the same code only once when submitted simultaneously", async () => {
    const client = db();
    const secret = generateTotpSecret();
    await client.user.update({
      where: { id: customerId },
      data: {
        totpSecret: encryptSecret(secret),
        totpEnabled: true,
        totpLastCounter: null,
        totpRecoveryCodes: [],
      },
    });
    const code = totp(secret);
    const results = await Promise.all([
      verifySecondFactor(customerId, code),
      verifySecondFactor(customerId, code),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    // and a plain sequential replay is refused too
    await expect(verifySecondFactor(customerId, code)).resolves.toBe(false);
  });
});
