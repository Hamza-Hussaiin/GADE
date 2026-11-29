import { describe, expect, it } from "vitest";
import {
  prepareImage,
  sniffImageType,
  stripPngMetadata,
  stripWebpMetadata,
} from "@/server/image-data";

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, 0); // CRC placeholder; the stripper keeps bytes as-is
  return out;
}

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function samplePng(): Uint8Array {
  const ihdr = pngChunk("IHDR", new Uint8Array(13));
  const text = pngChunk("tEXt", new TextEncoder().encode("GPS: 31.5, 74.3"));
  const idat = pngChunk("IDAT", new Uint8Array([1, 2, 3]));
  const iend = pngChunk("IEND", new Uint8Array(0));
  const all = [PNG_SIGNATURE, ihdr, text, idat, iend];
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const chunk of all) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

function sampleWebp(): Uint8Array {
  // RIFF header + one VP8 chunk + one EXIF chunk.
  const vp8 = new Uint8Array(8 + 4);
  vp8.set(new TextEncoder().encode("VP8 "), 0);
  new DataView(vp8.buffer).setUint32(4, 4, true);
  const exif = new Uint8Array(8 + 6);
  exif.set(new TextEncoder().encode("EXIF"), 0);
  new DataView(exif.buffer).setUint32(4, 6, true);
  const body = new Uint8Array(vp8.length + exif.length);
  body.set(vp8, 0);
  body.set(exif, vp8.length);
  const out = new Uint8Array(12 + body.length);
  out.set(new TextEncoder().encode("RIFF"), 0);
  new DataView(out.buffer).setUint32(4, 4 + body.length, true);
  out.set(new TextEncoder().encode("WEBP"), 8);
  out.set(body, 12);
  return out;
}

const JPEG_WITH_EXIF = new Uint8Array([
  0xff, 0xd8, // SOI
  0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // APP1 "Exif"
  0xff, 0xda, 0x00, 0x02, 0x99, // SOS + scan byte
]);

describe("image-data (audit MIN-02)", () => {
  it("sniffs the real format from magic bytes", () => {
    expect(sniffImageType(samplePng())).toBe("png");
    expect(sniffImageType(sampleWebp())).toBe("webp");
    expect(sniffImageType(JPEG_WITH_EXIF)).toBe("jpg");
    expect(sniffImageType(new TextEncoder().encode("<svg></svg>"))).toBeNull();
    expect(sniffImageType(new Uint8Array([1, 2, 3]))).toBeNull();
  });

  it("strips PNG text/metadata chunks and keeps the image chunks", () => {
    const stripped = stripPngMetadata(samplePng());
    const asText = new TextDecoder("latin1").decode(stripped);
    expect(asText).not.toContain("tEXt");
    expect(asText).not.toContain("GPS");
    expect(asText).toContain("IHDR");
    expect(asText).toContain("IDAT");
    expect(asText).toContain("IEND");
  });

  it("strips WebP EXIF chunks and fixes the RIFF size", () => {
    const stripped = stripWebpMetadata(sampleWebp());
    const asText = new TextDecoder("latin1").decode(stripped);
    expect(asText).not.toContain("EXIF");
    expect(asText).toContain("VP8 ");
    expect(new DataView(stripped.buffer).getUint32(4, true)).toBe(stripped.length - 8);
  });

  it("prepareImage rejects a renamed file whose bytes disagree with its type", () => {
    expect(() => prepareImage(samplePng(), "image/jpeg")).toThrow();
    const ok = prepareImage(samplePng(), "image/png");
    expect(ok.extension).toBe("png");
    expect(ok.mime).toBe("image/png");
  });

  it("prepareImage rejects non-images outright (no SVG)", () => {
    expect(() =>
      prepareImage(new TextEncoder().encode("<svg onload=alert(1)>"), "image/svg+xml"),
    ).toThrow();
  });
});
