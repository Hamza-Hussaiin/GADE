import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { AuthError } from "@/server/auth/permissions";

/**
 * Upload storage (audit MAJ-18).
 *
 * Uploads used to be written straight to `public/` on local disk.
 * That works in development and on a single long-lived server, but
 * serverless/ephemeral hosts (Vercel above all) throw the files away
 * and cannot serve them back reliably. This module is the single
 * choke point:
 *
 * - With CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and
 *   CLOUDINARY_API_SECRET set, files go to Cloudinary (signed
 *   upload, no SDK) under the `gade/` folder and the returned
 *   secure URL is what gets stored.
 * - Without them, files are written under `public/` exactly as
 *   before and the storage key itself is the URL.
 *
 * Callers pass a storage key like "/products/tee-abc123.webp" and
 * store whatever URL comes back.
 */

function cloudinaryConfig(): {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
} | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

/** True when uploads go to Cloudinary instead of local disk. */
export function isRemoteStorage(): boolean {
  return cloudinaryConfig() !== null;
}

/** The configured Cloudinary cloud name, or null on local storage. */
export function cloudinaryCloudName(): string | null {
  return cloudinaryConfig()?.cloudName ?? null;
}

/**
 * Cloudinary's signature: SHA-1 of the signed parameters, sorted by
 * key and joined as `key=value&...`, with the API secret appended.
 */
export function cloudinarySignature(
  params: Record<string, string>,
  apiSecret: string,
): string {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1")
    .update(toSign + apiSecret)
    .digest("hex");
}

/** True when a URL is a delivery URL of the given Cloudinary cloud. */
export function isOwnCloudinaryUrl(url: string, cloudName: string): boolean {
  return url.startsWith(`https://res.cloudinary.com/${cloudName}/`);
}

/**
 * Signed parameters for a DIRECT browser-to-Cloudinary video upload
 * (owner request, 2026-12-03). Product videos are far too large to
 * post through the site itself — a serverless host caps each request
 * at a few MB — so the browser sends the file straight to
 * Cloudinary and only the resulting URL comes back to us. The API
 * secret never leaves the server: it only produces this signature.
 * Returns null when Cloudinary is not configured (the caller then
 * falls back to an ordinary form upload to local storage).
 */
export function createDirectVideoUpload(): {
  cloudName: string;
  apiKey: string;
  timestamp: string;
  folder: string;
  signature: string;
} | null {
  const config = cloudinaryConfig();
  if (!config) return null;
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const folder = "gade/products";
  const signature = cloudinarySignature(
    { folder, timestamp },
    config.apiSecret,
  );
  return {
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    timestamp,
    folder,
    signature,
  };
}

async function saveToCloudinary(
  storageKey: string,
  data: Uint8Array,
  resourceType: "image" | "video" = "image",
): Promise<string> {
  const config = cloudinaryConfig();
  if (!config) throw new Error("Cloudinary is not configured.");
  const folder = `gade${path.posix.dirname(storageKey)}`;
  const publicId = path.posix.basename(storageKey).replace(/\.[^.]+$/, "");
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = cloudinarySignature(
    { folder, public_id: publicId, timestamp },
    config.apiSecret,
  );
  const form = new FormData();
  form.set(
    "file",
    `data:application/octet-stream;base64,${Buffer.from(data).toString("base64")}`,
  );
  form.set("folder", folder);
  form.set("public_id", publicId);
  form.set("timestamp", timestamp);
  form.set("api_key", config.apiKey);
  form.set("signature", signature);
  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${config.cloudName}/${resourceType}/upload`,
    { method: "POST", body: form },
  );
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Cloudinary upload failed (${response.status}): ${detail}`);
  }
  const result = (await response.json()) as { secure_url?: string };
  if (!result.secure_url) {
    throw new Error("Cloudinary upload returned no URL.");
  }
  return result.secure_url;
}

/**
 * Save an uploaded file and return the URL to store: the storage key
 * itself for local disk, or the Cloudinary secure URL when remote
 * storage is configured.
 *
 * Failures are translated into a plain AuthError (owner fix,
 * 2026-12-03): a raw filesystem error here — above all the read-only
 * disk of a serverless host with Cloudinary not yet connected —
 * used to escape as an unhandled exception and land the owner on
 * the generic error page in the middle of adding a product picture.
 */
async function savePublic(
  storageKey: string,
  data: Uint8Array,
  resourceType: "image" | "video",
  failureMessage: string,
): Promise<string> {
  try {
    if (isRemoteStorage()) {
      return await saveToCloudinary(storageKey, data, resourceType);
    }
    const filePath = path.join(
      process.cwd(),
      "public",
      storageKey.replace(/^\//, ""),
    );
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, Buffer.from(data));
    return storageKey;
  } catch {
    throw new AuthError("UNAVAILABLE", failureMessage);
  }
}

export async function savePublicFile(
  storageKey: string,
  data: Uint8Array,
): Promise<string> {
  return savePublic(
    storageKey,
    data,
    "image",
    "The picture could not be saved. On the live site, uploads can only be kept once Cloudinary is connected in the server settings.",
  );
}

/** The video twin of savePublicFile (product videos, 2026-12-03). */
export async function savePublicVideoFile(
  storageKey: string,
  data: Uint8Array,
): Promise<string> {
  return savePublic(
    storageKey,
    data,
    "video",
    "The video could not be saved. On the live site, uploads can only be kept once Cloudinary is connected in the server settings.",
  );
}
