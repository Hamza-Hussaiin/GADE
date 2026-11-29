import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { AuthError } from "@/server/auth/permissions";

/**
 * Customer photo uploads (FR-REV-3, final slice): reviews and return
 * requests. Validates type and size, strips JPEG metadata segments
 * (EXIF location data lives in APP1) and stores under public/<folder>
 * with a unique name, the same local-disk pattern as product images.
 */

export const PHOTO_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/**
 * Remove APPn metadata segments (except the JFIF APP0 header) and
 * comment segments from JPEG bytes. Returns the input untouched when
 * it is not a parseable JPEG.
 */
export function stripJpegMetadata(data: Uint8Array): Uint8Array {
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) return data;
  const chunks: Uint8Array[] = [data.subarray(0, 2)];
  let offset = 2;
  while (offset + 4 <= data.length) {
    if (data[offset] !== 0xff) return data;
    const marker = data[offset + 1];
    if (marker === 0xda) {
      // Start of scan: the rest of the file is image data.
      chunks.push(data.subarray(offset));
      return concat(chunks);
    }
    const length = (data[offset + 2] << 8) | data[offset + 3];
    if (length < 2 || offset + 2 + length > data.length) return data;
    const isMetadata =
      (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe; // APP1-APP15, COM
    if (!isMetadata) {
      chunks.push(data.subarray(offset, offset + 2 + length));
    }
    offset += 2 + length;
  }
  return concat(chunks);
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

/** Validate and store one uploaded photo; returns its public URL. */
export async function saveCustomerPhoto(
  file: File,
  folder: "reviews" | "returns",
): Promise<string> {
  const extension = PHOTO_TYPES[file.type];
  if (!extension) {
    throw new AuthError("VALIDATION", "Photos must be PNG, JPEG or WebP files.");
  }
  if (file.size > MAX_PHOTO_BYTES) {
    throw new AuthError("VALIDATION", "Each photo can be at most 5 MB.");
  }
  let data: Uint8Array = new Uint8Array(await file.arrayBuffer());
  if (extension === "jpg") {
    data = stripJpegMetadata(data);
  }
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const url = `/${folder}/${unique}.${extension}`;
  const dir = path.join(process.cwd(), "public", folder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${unique}.${extension}`), Buffer.from(data));
  return url;
}
