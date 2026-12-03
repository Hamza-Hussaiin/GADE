"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { User } from "@prisma/client";
import { getCurrentUser } from "@/server/auth/session";
import { AuthError, requirePermission } from "@/server/auth/permissions";
import { firstIssue } from "@/server/auth/validation";
import { stockAdjustSchema, stockSetSchema } from "@/server/catalog-schemas";
import { adjustStock, setStock } from "@/server/services/inventory";

/**
 * Inventory admin Server Actions (M2). Guarded by `inventory.manage`;
 * the change itself goes through the inventory service — the only
 * stock mutation path — which writes the movement ledger row and
 * audit-logs admin adjustments.
 */

function backTo(message: {
  notice?: string;
  error?: string;
  variantId?: string;
}): never {
  const params = new URLSearchParams();
  if (message.notice) params.set("notice", message.notice);
  if (message.error) params.set("error", message.error);
  if (message.variantId) params.set("variant", message.variantId);
  const query = params.toString();
  redirect(query ? `/admin/inventory?${query}` : "/admin/inventory");
}

async function requireInventoryManager(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  try {
    return requirePermission(user, "inventory.manage");
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: "You do not have permission to manage inventory." });
    }
    throw error;
  }
}

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function adjustStockAction(formData: FormData): Promise<void> {
  const actor = await requireInventoryManager();
  const parsed = stockAdjustSchema.safeParse({
    variantId: formValue(formData, "variantId"),
    delta: formValue(formData, "delta"),
    note: formValue(formData, "note"),
  });
  if (!parsed.success) {
    backTo({ error: firstIssue(parsed.error) });
  }
  try {
    const stock = await adjustStock(
      parsed.data.variantId,
      parsed.data.delta,
      "adjustment",
      actor.id,
      parsed.data.note ?? undefined,
    );
    revalidatePath("/admin/inventory");
    revalidatePath("/shop");
    backTo({
      notice: `Stock adjusted. New level: ${stock}.`,
      variantId: parsed.data.variantId,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: error.message, variantId: parsed.data.variantId });
    }
    throw error;
  }
}

/**
 * Set a variant's stock to an exact level (owner request, 2026-12-03):
 * the companion to the +/− adjustment above, for "there are N of
 * these on the shelf" stocktakes. Goes through the same inventory
 * service, so the ledger records the change either way.
 */
export async function setStockAction(formData: FormData): Promise<void> {
  const actor = await requireInventoryManager();
  const parsed = stockSetSchema.safeParse({
    variantId: formValue(formData, "variantId"),
    target: formValue(formData, "target"),
    note: formValue(formData, "note"),
  });
  if (!parsed.success) {
    backTo({ error: firstIssue(parsed.error) });
  }
  try {
    const stock = await setStock(
      parsed.data.variantId,
      parsed.data.target,
      actor.id,
      parsed.data.note ?? undefined,
    );
    revalidatePath("/admin/inventory");
    revalidatePath("/shop");
    backTo({
      notice: `Stock set. New level: ${stock}.`,
      variantId: parsed.data.variantId,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: error.message, variantId: parsed.data.variantId });
    }
    throw error;
  }
}
