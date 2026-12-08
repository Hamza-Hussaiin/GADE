import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import { hashPassword } from "@/server/auth/password";
import { createAuthToken } from "@/server/auth/tokens";
import { deleteAccount } from "@/server/services/staff";

/**
 * Permanent account deletion (owner request, 2026-12-08): the Staff
 * and Customers pages gain a Delete account control that removes
 * the user row, so the email can register again as a brand new
 * customer. The guards live in the service and are covered here
 * against the real database:
 *
 * 1. Only a Super Admin may delete (staff.manage is not enough).
 * 2. Nobody can delete themself.
 * 3. A Super Admin account can never be deleted this way.
 * 4. An account with orders is refused — staff are told to
 *    deactivate instead; customers get the plain refusal.
 * 5. A clean account deletes, staff or customer: the row and its
 *    auth tokens are gone and the deletion is in the audit log.
 */

function db() {
  const client = getDb();
  if (!client) throw new Error("Integration database is not configured.");
  return client;
}

let adminId: string;
let secondAdminId: string;
let managerId: string;
let deletableId: string;
let withOrderId: string;
let cleanCustomerId: string;
let customerWithOrderId: string;

async function makeOrder(userId: string, email: string) {
  await db().order.create({
    data: {
      userId,
      customerName: "Delete Test",
      customerEmail: email,
      mobile: "03001234567",
      addressLine: "1 Test Street",
      city: "Karachi",
      province: "Sindh",
      subtotalPaisa: 100000,
      shippingPaisa: 25000,
      totalPaisa: 125000,
    },
  });
}

beforeAll(async () => {
  const client = db();
  const admin = await client.user.findUnique({
    where: { email: "admin@gade.test" },
  });
  if (!admin) throw new Error("Seeded super admin is missing.");
  adminId = admin.id;

  const passwordHash = await hashPassword("DeleteTest123!");

  const secondAdmin = await client.user.create({
    data: {
      name: "Del Second Admin",
      email: "del-second-admin@gade.test",
      passwordHash,
      role: "super_admin",
      status: "active",
    },
  });
  secondAdminId = secondAdmin.id;

  const manager = await client.user.create({
    data: {
      name: "Del Manager",
      email: "del-manager@gade.test",
      passwordHash,
      role: "staff",
      status: "active",
      permissions: { "staff.manage": true, "orders.view": true },
    },
  });
  managerId = manager.id;

  const deletable = await client.user.create({
    data: {
      name: "Del Suspended Staff",
      email: "del-suspended@gade.test",
      passwordHash,
      role: "staff",
      status: "suspended",
      permissions: { "orders.view": true },
    },
  });
  deletableId = deletable.id;
  // A live auth token proves the row's dependents cascade away.
  await createAuthToken(deletableId, "password_reset");

  const withOrder = await client.user.create({
    data: {
      name: "Del Staff With Order",
      email: "del-with-order@gade.test",
      passwordHash,
      role: "staff",
      status: "active",
      permissions: { "orders.view": true },
    },
  });
  withOrderId = withOrder.id;
  await makeOrder(withOrderId, "del-with-order@gade.test");

  const cleanCustomer = await client.user.create({
    data: {
      name: "Del Clean Customer",
      email: "del-clean-customer@gade.test",
      passwordHash,
      role: "customer",
      status: "active",
    },
  });
  cleanCustomerId = cleanCustomer.id;

  const customerWithOrder = await client.user.create({
    data: {
      name: "Del Customer With Order",
      email: "del-customer-order@gade.test",
      passwordHash,
      role: "customer",
      status: "active",
    },
  });
  customerWithOrderId = customerWithOrder.id;
  await makeOrder(customerWithOrderId, "del-customer-order@gade.test");
});

describe("account deletion guards", () => {
  it("refuses a non-Super-Admin actor, even one holding staff.manage", async () => {
    await expect(deleteAccount(managerId, deletableId)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    const after = await db().user.findUnique({ where: { id: deletableId } });
    expect(after).not.toBeNull();
  });

  it("refuses the Super Admin deleting themself", async () => {
    await expect(deleteAccount(adminId, adminId)).rejects.toMatchObject({
      code: "VALIDATION",
    });
    const after = await db().user.findUnique({ where: { id: adminId } });
    expect(after).not.toBeNull();
  });

  it("refuses a Super Admin target", async () => {
    await expect(deleteAccount(adminId, secondAdminId)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    const after = await db().user.findUnique({
      where: { id: secondAdminId },
    });
    expect(after).not.toBeNull();
  });

  it("refuses a staff account that has orders, pointing at deactivation", async () => {
    await expect(deleteAccount(adminId, withOrderId)).rejects.toMatchObject({
      code: "VALIDATION",
      message: expect.stringContaining("Deactivate it instead"),
    });
    const after = await db().user.findUnique({ where: { id: withOrderId } });
    expect(after).not.toBeNull();
  });

  it("refuses a customer account that has orders, with the plain message", async () => {
    await expect(
      deleteAccount(adminId, customerWithOrderId),
    ).rejects.toMatchObject({
      code: "VALIDATION",
      message: "This account has orders and cannot be deleted.",
    });
    const after = await db().user.findUnique({
      where: { id: customerWithOrderId },
    });
    expect(after).not.toBeNull();
  });

  it("refuses a missing account", async () => {
    await expect(
      deleteAccount(adminId, "missing-account-id"),
    ).rejects.toMatchObject({
      code: "VALIDATION",
      message: expect.stringContaining("not found"),
    });
  });
});

describe("account deletion happy paths", () => {
  it("deletes a clean suspended staff account and writes the audit entry", async () => {
    const deleted = await deleteAccount(adminId, deletableId);
    expect(deleted.email).toBe("del-suspended@gade.test");
    expect(deleted.role).toBe("staff");
    expect(deleted.status).toBe("suspended");

    const after = await db().user.findUnique({ where: { id: deletableId } });
    expect(after).toBeNull();

    const tokens = await db().authToken.count({
      where: { userId: deletableId },
    });
    expect(tokens).toBe(0);

    const entry = await db().auditLog.findFirst({
      where: {
        action: "user.delete",
        entity: "user",
        entityId: deletableId,
      },
    });
    expect(entry).not.toBeNull();
    expect(entry?.actorId).toBe(adminId);
    const oldValue = (entry?.oldValue ?? {}) as Record<string, unknown>;
    expect(oldValue.email).toBe("del-suspended@gade.test");
    expect(oldValue.role).toBe("staff");
    expect(oldValue.status).toBe("suspended");
  });

  it("deletes a clean customer account and writes the audit entry", async () => {
    const deleted = await deleteAccount(adminId, cleanCustomerId);
    expect(deleted.email).toBe("del-clean-customer@gade.test");
    expect(deleted.role).toBe("customer");

    const after = await db().user.findUnique({
      where: { id: cleanCustomerId },
    });
    expect(after).toBeNull();

    const entry = await db().auditLog.findFirst({
      where: {
        action: "user.delete",
        entity: "user",
        entityId: cleanCustomerId,
      },
    });
    expect(entry).not.toBeNull();
    expect(entry?.actorId).toBe(adminId);
    const oldValue = (entry?.oldValue ?? {}) as Record<string, unknown>;
    expect(oldValue.email).toBe("del-clean-customer@gade.test");
    expect(oldValue.role).toBe("customer");
  });
});
