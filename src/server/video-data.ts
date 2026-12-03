/**
 * Video upload sniffing (owner request, 2026-12-03): the same
 * never-trust-the-browser discipline as image-data.ts — a video is
 * accepted only when its magic bytes say it really is one of the
 * supported formats, whatever the file name or declared MIME type
 * claims.
 */

export interface SniffedVideo {
  mime: string;
  extension: string;
}

/** MP4 and QuickTime carry an "ftyp" box at offset 4. */
function hasFtypBox(data: Uint8Array): boolean {
  return (
    data.length >= 12 &&
    data[4] === 0x66 && // f
    data[5] === 0x74 && // t
    data[6] === 0x79 && // y
    data[7] === 0x70 // p
  );
}

/** WebM is an EBML document: 1A 45 DF A3. */
function hasEbmlHeader(data: Uint8Array): boolean {
  return (
    data.length >= 4 &&
    data[0] === 0x1a &&
    data[1] === 0x45 &&
    data[2] === 0xdf &&
    data[3] === 0xa3
  );
}

export function sniffVideo(data: Uint8Array): SniffedVideo | null {
  if (hasFtypBox(data)) {
    // The brand at offset 8 distinguishes QuickTime ("qt  ") from
    // the MP4 family; both play in every modern browser either way,
    // and the stored extension follows the brand.
    const brand = String.fromCharCode(data[8]!, data[9]!, data[10]!, data[11]!);
    if (brand.startsWith("qt")) {
      return { mime: "video/quicktime", extension: "mov" };
    }
    return { mime: "video/mp4", extension: "mp4" };
  }
  if (hasEbmlHeader(data)) {
    return { mime: "video/webm", extension: "webm" };
  }
  return null;
}
