"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { User, UserStatus } from "@prisma/client";
import { getCurrentUser } from "@/server/auth/session";
import {
  AuthError,
  PERMISSIONS,
  requirePermission,
  type PermissionFlags,
} from "@/server/auth/permissions";
import { firstIssue, staffCreateSchema } from "@/server/auth/validation";
import * as staffService from "@/server/services/staff";

/**
 * Staff admin Server Actions (M1). Every action re-checks
 * `staff.manage` server-side (the page check alone is not a guard) and
 * every mutation is audit-logged inside the staff service. Results are
 * reported back to the page via `?notice=` / `?error=` query params.
 */

function backTo(message: { notice?: string; error?: string }): never {
  const params = new URLSearchParams();
  if (message.notice) params.set("notice", message.notice);
  if (message.error) params.set("error", message.error);
  const query = params.toString();
  redirect(query ? `/admin/staff?${query}` : "/admin/staff");
}

async function requireStaffManager(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  try {
    return requirePermission(user, "staff.manage");
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: "You do not have permission to manage staff." });
    }
    throw error;
  }
}

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** Read the permission checkboxes (`perm.<permission>` = "on"). */
function readPermissionFlags(formData: FormData): PermissionFlags {
  const flags: PermissionFlags = {};
  for (const permission of PERMISSIONS) {
    flags[permission] = formData.get(`perm.${permission}`) === "on";
  }
  return flags;
}

export async function createStaffAction(formData: FormData): Promise<void> {
  const actor = await requireStaffManager();

  const parsed = staffCreateSchema.safeParse({
    name: formValue(formData, "name"),
    email: formValue(formData, "email"),
    password: formValue(formData, "password"),
    permissions: readPermissionFlags(formData),
  });
  if (!parsed.success) {
    backTo({ error: firstIssue(parsed.error) });
  }

  try {
    await staffService.createStaff(actor.id, parsed.data);
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: error.message });
    }
    throw error;
  }
  revalidatePath("/admin/staff");
  backTo({
    notice:
      "Staff account created. They must change the initial password on first login.",
  });
}

export async function staffStatusAction(formData: FormData): Promise<void> {
  const actor = await requireStaffManager();
  const userId = formValue(formData, "userId");
  const status = formValue(formData, "status");

  if (userId === actor.id) {
    backTo({ error: "You cannot change your own account status." });
  }
  if (status !== "active" && status !== "suspended" && status !== "deactivated") {
    backTo({ error: "Invalid status." });
  }

  try {
    await staffService.setStaffStatus(actor.id, userId, status as UserStatus);
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: error.message });
    }
    throw error;
  }
  revalidatePath("/admin/staff");
  backTo({ notice: "Account status updated." });
}

/**
 * Permanently delete an account (owner request, 2026-12-08). The
 * staff.manage check here is only the door: the service itself
 * refuses anyone who is not a Super Admin, refuses Super Admin
 * targets and self-deletion, and refuses accounts with orders — and
 * every refusal lands back on the page as a visible error.
 */
export async function staffDeleteAction(formData: FormData): Promise<void> {
  const actor = await requireStaffManager();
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
  revalidatePath("/admin/staff");
  backTo({
    notice: `Account deleted for ${deletedEmail}. The email is free to register again.`,
  });
}

export async function staffPermissionsAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireStaffManager();
  const userId = formValue(formData, "userId");
  if (!userId) {
    backTo({ error: "Missing account." });
  }

  try {
    await staffService.setStaffPermissions(
      actor.id,
      userId,
      readPermissionFlags(formData),
    );
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: error.message });
    }
    throw error;
  }
  revalidatePath("/admin/staff");
  backTo({ notice: "Permissions updated." });
}
