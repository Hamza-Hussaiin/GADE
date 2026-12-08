"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { User } from "@prisma/client";
import { getCurrentUser } from "@/server/auth/session";
import { AuthError, requirePermission } from "@/server/auth/permissions";
import * as staffService from "@/server/services/staff";

/**
 * Customer admin Server Actions (owner request, 2026-12-08). The one
 * action here is permanent account deletion, guarded exactly like
 * the Staff actions: `staff.manage` at the door, and the service
 * itself refuses anyone who is not a Super Admin, Super Admin
 * targets, self-deletion and accounts with orders. Results are
 * reported back to the page via `?notice=` / `?error=` query params.
 */

function backTo(message: { notice?: string; error?: string }): never {
  const params = new URLSearchParams();
  if (message.notice) params.set("notice", message.notice);
  if (message.error) params.set("error", message.error);
  const query = params.toString();
  redirect(query ? `/admin/customers?${query}` : "/admin/customers");
}

async function requireAccountManager(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  try {
    return requirePermission(user, "staff.manage");
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: "You do not have permission to manage customers." });
    }
    throw error;
  }
}

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** Permanently delete a customer account (Super Admin only). */
export async function customerDeleteAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireAccountManager();
  const userId = formValue(formData, "userId");
  if (!userId) {
    backTo({ error: "Missing account." });
  }
  if (userId === actor.id) {
    backTo({ error: "You cannot delete your own account." });
  }

  let deletedEmail = "";
  try {
    const deleted = await staffService.deleteAccount(actor.id, userId);
    deletedEmail = deleted.email;
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: error.message });
    }
    throw error;
  }
  revalidatePath("/admin/customers");
  backTo({
    notice: `Account deleted for ${deletedEmail}. The email is free to register again.`,
  });
}
