"use server";

import { revalidatePath } from "next/cache";
import type { OrderStatus } from "@prisma/client";
import { requireUser } from "@/server/auth/session";
import { AuthError, requirePermission, type Permission } from "@/server/auth/permissions";
import * as orders from "@/server/services/orders";
import {
  findStepBackTransition,
  findTransition,
  type OrderStatusValue,
} from "@/lib/order-machine";

/**
 * Admin order transitions (FR-ORD-5). The permission for the specific
 * move comes from the state machine itself, so the UI and the guard can
 * never drift apart. The service remains the only status path.
 */
export async function transitionAction(input: {
  orderId: string;
  to: OrderStatus;
  courier?: string;
  tracking?: string;
  note?: string;
  /** Step-back correction: one step back along the forward chain, no customer email. */
  correction?: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const current = await orders.getOrderAdmin(input.orderId);
    if (!current) throw new AuthError("VALIDATION", "Order not found.");
    if (input.correction) {
      const rule = findStepBackTransition(
        current.status as OrderStatusValue,
        input.to as OrderStatusValue,
      );
      if (!rule) {
        throw new AuthError(
          "VALIDATION",
          `An order cannot step back from ${current.status} to ${input.to}.`,
        );
      }
      requirePermission(user, "orders.process");
      await orders.transitionOrder(input.orderId, input.to, {
        actorId: user.id,
        actorKind: "staff",
        note: input.note,
        isCorrection: true,
      });
      revalidatePath(`/admin/orders/${input.orderId}`);
      revalidatePath("/admin/orders");
      return { ok: true };
    }
    const rule = findTransition(
      current.status as OrderStatusValue,
      input.to as OrderStatusValue,
      "staff",
    );
    if (!rule) {
      throw new AuthError(
        "VALIDATION",
        `An order cannot move from ${current.status} to ${input.to}.`,
      );
    }
    if (rule.permission) {
      requirePermission(user, rule.permission as Permission);
    }
    await orders.transitionOrder(input.orderId, input.to, {
      actorId: user.id,
      actorKind: "staff",
      courier: input.courier,
      tracking: input.tracking,
      note: input.note,
    });
    revalidatePath(`/admin/orders/${input.orderId}`);
    revalidatePath("/admin/orders");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof AuthError ? error.message : "Could not update the order.",
    };
  }
}

/**
 * Resolve a return request (FR-ORD-8/9, final slice): refund or
 * decline. Guarded by orders.refund, the same permission the state
 * machine requires for both moves out of return_requested.
 */
export async function resolveReturnAction(input: {
  requestId: string;
  orderId: string;
  decision: "refunded" | "declined";
  note?: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    requirePermission(user, "orders.refund");
    await orders.resolveReturnRequest(user.id, input.requestId, input.decision, input.note);
    revalidatePath(`/admin/orders/${input.orderId}`);
    revalidatePath("/admin/orders");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof AuthError
          ? error.message
          : "Could not resolve the return request.",
    };
  }
}
