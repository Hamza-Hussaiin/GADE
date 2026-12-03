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
import { sniffVideo } from "@/server/video-data";
import { createDirectVideoUpload } from "@/server/storage";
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

/* ------------------------------------------------------------------ */
/* Home page video (owner request, 2026-12-03): the same two upload   */
/* routes as the product video — a form post for local storage, and   */
/* a signed direct-to-Cloudinary upload on the live site.             */
/* ------------------------------------------------------------------ */

const MAX_HOME_VIDEO_FORM_BYTES = 25 * 1024 * 1024;

export async function uploadHomeVideoAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireBrandManager();

  const file = formData.get("video");
  if (!(file instanceof File) || file.size === 0) {
    backTo({ error: "Choose a video file to upload." });
  }
  if (file.size > MAX_HOME_VIDEO_FORM_BYTES) {
    backTo({ error: "Video file is too large (maximum 25 MB here)." });
  }
  const data = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffVideo(data);
  if (!sniffed) {
    backTo({ error: "That file is not an MP4, WebM or MOV video." });
  }

  try {
    await brandService.saveHomeVideo(actor.id, {
      data,
      extension: sniffed.extension,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: error.message });
    }
    throw error;
  }

  revalidatePath("/", "layout");
  backTo({ notice: "Home page video saved. It now shows on the home page." });
}

export async function getHomeVideoUploadSignatureAction(): Promise<ReturnType<
  typeof createDirectVideoUpload
>> {
  await requireBrandManager();
  return createDirectVideoUpload();
}

export async function saveHomeVideoUrlAction(
  url: string,
): Promise<{ ok: boolean; error?: string }> {
  const actor = await requireBrandManager();
  try {
    await brandService.setHomeVideoUrl(actor.id, url);
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "The video could not be saved." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteHomeVideoAction(): Promise<void> {
  const actor = await requireBrandManager();
  try {
    await brandService.deleteHomeVideo(actor.id);
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: error.message });
    }
    throw error;
  }
  revalidatePath("/", "layout");
  backTo({ notice: "Home page video removed. The home page is back to normal." });
}

/* ------------------------------------------------------------------ */
/* Home page banner (owner request, 2026-12-03): the paragraph and   */
/* the picture at the top of the home page, edited from Brand        */
/* Settings. Saving an empty text box, or removing the picture,      */
/* brings the original back.                                         */
/* ------------------------------------------------------------------ */

export async function saveHeroTextAction(formData: FormData): Promise<void> {
  const actor = await requireBrandManager();
  const text = formValue(formData, "heroText");
  if (text.length > 400) {
    backTo({ error: "That text is too long (maximum 400 characters)." });
  }
  try {
    await brandService.saveHeroText(actor.id, text);
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: error.message });
    }
    throw error;
  }
  revalidatePath("/", "layout");
  backTo({ notice: "Home page banner text saved." });
}

const HERO_IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
const MAX_HERO_IMAGE_BYTES = 5 * 1024 * 1024;

export async function uploadHeroImageAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireBrandManager();

  const file = formData.get("heroImage");
  if (!(file instanceof File) || file.size === 0) {
    backTo({ error: "Choose a picture file to upload." });
  }
  if (!HERO_IMAGE_TYPES[file.type]) {
    backTo({ error: "The banner picture must be a PNG, JPEG or WebP file." });
  }
  if (file.size > MAX_HERO_IMAGE_BYTES) {
    backTo({ error: "That picture is too large (maximum 5 MB)." });
  }

  try {
    const prepared = prepareImage(
      new Uint8Array(await file.arrayBuffer()),
      file.type,
    );
    await brandService.saveHeroImage(actor.id, {
      data: prepared.data,
      extension: prepared.extension,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: error.message });
    }
    throw error;
  }

  revalidatePath("/", "layout");
  backTo({ notice: "Home page banner picture saved." });
}

export async function deleteHeroImageAction(): Promise<void> {
  const actor = await requireBrandManager();
  try {
    await brandService.deleteHeroImage(actor.id);
  } catch (error) {
    if (error instanceof AuthError) {
      backTo({ error: error.message });
    }
    throw error;
  }
  revalidatePath("/", "layout");
  backTo({
    notice: "Banner picture removed. The original picture is back.",
  });
}
