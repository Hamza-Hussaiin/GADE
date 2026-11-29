"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { User } from "@prisma/client";
import { getCurrentUser } from "@/server/auth/session";
import { AuthError, requirePermission } from "@/server/auth/permissions";
import {
  brandSettingsSchema,
  firstIssue,
} from "@/server/auth/validation";
import { prepareImage } from "@/server/image-data";
import * as brandService from "@/server/services/brand";

/**
 * Brand Settings admin Server Actions (P1.3, delivered with M1).
 * Every action re-checks `brand.manage` server-side; mutations are
 * audit-logged inside the brand service.
 */

function backTo(message: { notice?: string; error?: string }): never {
  const params = new URLSearchParams();
  if (message.notice) params.set("notice", message.notice);
  if (message.error) params.set("error", message.error);
  const query = params.toString();
  redirect(query ? `/admin/brand?${query}` : "/admin/brand");
}

async function requireBrandManager(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  try {
    return requirePermission(user, "brand.manage");
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: "You do not have permission to manage brand settings." });
    }
    throw error;
  }
}

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function updateBrandSettingsAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireBrandManager();

  const parsed = brandSettingsSchema.safeParse({
    whatsappNumber: formValue(formData, "whatsappNumber"),
    whatsappPrefill: formValue(formData, "whatsappPrefill"),
    instagramUrl: formValue(formData, "instagramUrl"),
    facebookUrl: formValue(formData, "facebookUrl"),
    contactEmail: formValue(formData, "contactEmail"),
    phase: formValue(formData, "phase"),
  });
  if (!parsed.success) {
    backTo({ error: firstIssue(parsed.error) });
  }

  try {
    await brandService.updateBrandSettings(actor.id, parsed.data);
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: error.message });
    }
    throw error;
  }

  // The proxy reads the phase from the `gade_phase` cookie / SITE_PHASE
  // override (see src/proxy.ts), so mirror the switch into the cookie
  // for this browser; the database value remains the source of truth.
  const store = await cookies();
  store.set("gade_phase", parsed.data.phase, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });

  revalidatePath("/", "layout");
  backTo({ notice: "Brand settings saved." });
}

const LOGO_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

export async function uploadLogoAction(formData: FormData): Promise<void> {
  const actor = await requireBrandManager();

  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    backTo({ error: "Choose a logo file to upload." });
  }
  if (!LOGO_TYPES[file.type]) {
    backTo({ error: "Logo must be a PNG, JPEG or WebP file." });
  }
  if (file.size > MAX_LOGO_BYTES) {
    backTo({ error: "Logo file is too large (maximum 2 MB)." });
  }

  try {
    // Sniffed + metadata-stripped (audit MIN-02); SVG is no longer
    // accepted — a scriptable logo format has no place on the origin.
    const prepared = prepareImage(
      new Uint8Array(await file.arrayBuffer()),
      file.type,
    );
    await brandService.saveLogoUpload(actor.id, {
      data: prepared.data,
      mime: prepared.mime,
      extension: prepared.extension,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: error.message });
    }
    throw error;
  }

  revalidatePath("/", "layout");
  backTo({ notice: "Logo uploaded and now active everywhere." });
}

export async function rollbackLogoAction(formData: FormData): Promise<void> {
  const actor = await requireBrandManager();
  const version = Number(formValue(formData, "version"));
  if (!Number.isInteger(version) || version < 1) {
    backTo({ error: "Invalid logo version." });
  }

  try {
    await brandService.rollbackLogo(actor.id, version);
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: error.message });
    }
    throw error;
  }

  revalidatePath("/", "layout");
  backTo({ notice: `Logo rolled back to version ${version}.` });
}
