import { writeFile, mkdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { AuthError } from "@/server/auth/permissions";
import { prepareImage } from "@/server/image-data";

/**
 * Customer photo uploads (FR-REV-3, final slice): reviews and return
 * requests. The real format is sniffed from the bytes and metadata
 * (EXIF location data above all) is stripped for JPEG, PNG and WebP
 * alike — see `@/server/image-data` (audit MIN-02). Stored under
 * public/<folder> with a cryptographic random name, the same
 * local-disk pattern as product images.
 */

export const PHOTO_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export { stripJpegMetadata } from "@/server/image-data";

/** Validate and store one uploaded photo; returns its public URL. */
export async function saveCustomerPhoto(
  file: File,
  folder: "reviews" | "returns",
): Promise<string> {
  if (!PHOTO_TYPES[file.type]) {
    throw new AuthError("VALIDATION", "Photos must be PNG, JPEG or WebP files.");
  }
  if (file.size > MAX_PHOTO_BYTES) {
    throw new AuthError("VALIDATION", "Each photo can be at most 5 MB.");
  }
  const raw = new Uint8Array(await file.arrayBuffer());
  const prepared = prepareImage(raw, file.type);
  const unique = `${Date.now()}-${randomBytes(12).toString("hex")}`;
  const url = `/${folder}/${unique}.${prepared.extension}`;
  const dir = path.join(process.cwd(), "public", folder);
  await mkdir(dir, { recursive: true });
  await writeFile(
    path.join(dir, `${unique}.${prepared.extension}`),
    Buffer.from(prepared.data),
  );
  return url;
}
