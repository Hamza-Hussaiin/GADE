"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { AuthError } from "@/server/auth/permissions";
import * as orders from "@/server/services/orders";

/** Customer order actions (FR-ORD-7 cancel, FR-ORD-8 return request). */
export async function cancelOrderAction(orderId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    await orders.cancelOwnOrder(user.id, orderId);
    revalidatePath(`/account/orders/${orderId}`);
    revalidatePath("/account/orders");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof AuthError ? error.message : "Could not cancel this order." };
  }
}

export async function requestReturnAction(orderId: string, note: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    await orders.requestReturn(user.id, orderId, note || undefined);
    revalidatePath(`/account/orders/${orderId}`);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof AuthError ? error.message : "Could not request a return." };
  }
}

/**
 * Full return request (FR-ORD-8, final slice): items, reason and an
 * optional photo via form data. Returns a result object like the
 * other actions; the page form posts and shows the outcome.
 */
export async function createReturnRequestAction(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const orderId = String(formData.get("orderId") ?? "");
  try {
    const user = await requireUser();
    const photo = formData.get("photo");
    await orders.createReturnRequest(user.id, orderId, {
      reason: String(formData.get("reason") ?? ""),
      itemIds: formData.getAll("itemIds").map(String),
      photo: photo instanceof File && photo.size > 0 ? photo : null,
    });
    revalidatePath(`/account/orders/${orderId}`);
    revalidatePath("/account/orders");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof AuthError
          ? error.message
          : "Could not send the return request.",
    };
  }
}
