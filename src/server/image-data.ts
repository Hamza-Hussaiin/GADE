import { AuthError } from "@/server/auth/permissions";

/**
 * Image byte hygiene for every upload path (audit MIN-02).
 *
 * The browser-supplied MIME type is never trusted: the real format is
 * sniffed from magic bytes, the stored extension comes from the sniff,
 * and metadata chunks (EXIF location data above all) are stripped for
 * JPEG, PNG and WebP alike. Bytes that are not a parseable image of an
 * allowed format are rejected.
 */

export type ImageKind = "jpg" | "png" | "webp";

export const IMAGE_MIME_BY_KIND: Record<ImageKind, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/** The real format from magic bytes, or null when it is not one. */
export function sniffImageType(data: Uint8Array): ImageKind | null {
  if (
    data.length >= 3 &&
    data[0] === 0xff &&
    data[1] === 0xd8 &&
    data[2] === 0xff
  ) {
    return "jpg";
  }
  if (
    data.length >= 8 &&
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47 &&
    data[4] === 0x0d &&
    data[5] === 0x0a &&
    data[6] === 0x1a &&
    data[7] === 0x0a
  ) {
    return "png";
  }
  if (
    data.length >= 12 &&
    data[0] === 0x52 && // R
    data[1] === 0x49 && // I
    data[2] === 0x46 && // F
    data[3] === 0x46 && // F
    data[8] === 0x57 && // W
    data[9] === 0x45 && // E
    data[10] === 0x42 && // B
    data[11] === 0x50 // P
  ) {
    return "webp";
  }
  return null;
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

/**
 * Remove every PNG chunk except the ones the image needs to render
 * (IHDR, PLTE, tRNS, IDAT, IEND). This drops eXIf, tEXt, zTXt, iTXt
 * and any other ancillary carrier of location or text metadata.
 * Returns the input untouched when it is not a parseable PNG.
 */
export function stripPngMetadata(data: Uint8Array): Uint8Array {
  if (sniffImageType(data) !== "png") return data;
  const KEEP = new Set(["IHDR", "PLTE", "tRNS", "IDAT", "IEND"]);
  const chunks: Uint8Array[] = [data.subarray(0, 8)];
  let offset = 8;
  while (offset + 12 <= data.length) {
    const length =
      (data[offset] << 24) |
      (data[offset + 1] << 16) |
      (data[offset + 2] << 8) |
      data[offset + 3];
    if (length < 0 || offset + 12 + length > data.length) return data;
    const type = String.fromCharCode(
      data[offset + 4],
      data[offset + 5],
      data[offset + 6],
      data[offset + 7],
    );
    if (KEEP.has(type)) {
      chunks.push(data.subarray(offset, offset + 12 + length));
    }
    offset += 12 + length;
    if (type === "IEND") break;
  }
  return concat(chunks);
}

/**
 * Remove EXIF and XMP chunks from a WebP RIFF container and clear the
 * matching VP8X feature flags. Returns the input untouched when it is
 * not a parseable WebP.
 */
export function stripWebpMetadata(data: Uint8Array): Uint8Array {
  if (sniffImageType(data) !== "webp") return data;
  const chunks: Uint8Array[] = [];
  let offset = 12;
  while (offset + 8 <= data.length) {
    const type = String.fromCharCode(
      data[offset],
      data[offset + 1],
      data[offset + 2],
      data[offset + 3],
    );
    const size =
      data[offset + 4] |
      (data[offset + 5] << 8) |
      (data[offset + 6] << 16) |
      (data[offset + 7] << 24);
    if (size < 0 || offset + 8 + size > data.length) return data;
    const padded = size + (size % 2);
    if (type !== "EXIF" && type !== "XMP ") {
      const chunk = data.subarray(offset, offset + 8 + padded);
      if (type === "VP8X" && size >= 1) {
        // Copy before clearing the EXIF (bit 3) and XMP (bit 2) flags.
        const copy = new Uint8Array(chunk);
        copy[8] = copy[8] & ~0x0c;
        chunks.push(copy);
      } else {
        chunks.push(chunk);
      }
    }
    offset += 8 + padded;
  }
  const body = concat(chunks);
  const out = new Uint8Array(12 + body.length);
  out.set(data.subarray(0, 4), 0); // "RIFF"
  const riffSize = 4 + body.length;
  out[4] = riffSize & 0xff;
  out[5] = (riffSize >> 8) & 0xff;
  out[6] = (riffSize >> 16) & 0xff;
  out[7] = (riffSize >> 24) & 0xff;
  out.set(data.subarray(8, 12), 8); // "WEBP"
  out.set(body, 12);
  return out;
}

/** Strip metadata for the given kind. */
export function stripImageMetadata(data: Uint8Array, kind: ImageKind): Uint8Array {
  if (kind === "jpg") return stripJpegMetadata(data);
  if (kind === "png") return stripPngMetadata(data);
  return stripWebpMetadata(data);
}

/**
 * Validate uploaded bytes and return them metadata-free with the
 * sniffed extension and canonical MIME type. Throws AuthError
 * VALIDATION when the bytes are not an allowed image, or when the
 * claimed MIME type disagrees with the bytes (a renamed file).
 */
export function prepareImage(
  data: Uint8Array,
  claimedMime: string,
): { extension: ImageKind; mime: string; data: Uint8Array } {
  const kind = sniffImageType(data);
  if (!kind) {
    throw new AuthError(
      "VALIDATION",
      "That file is not a PNG, JPEG or WebP image.",
    );
  }
  if (claimedMime && IMAGE_MIME_BY_KIND[kind] !== claimedMime) {
    throw new AuthError(
      "VALIDATION",
      "The file contents do not match its image type.",
    );
  }
  return {
    extension: kind,
    mime: IMAGE_MIME_BY_KIND[kind],
    data: stripImageMetadata(data, kind),
  };
}
