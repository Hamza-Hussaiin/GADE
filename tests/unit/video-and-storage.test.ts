import { describe, expect, it } from "vitest";
import { sniffVideo } from "@/server/video-data";
import {
  cloudinarySignature,
  isOwnCloudinaryUrl,
} from "@/server/storage";

/**
 * Product media (2026-12-03): video sniffing never trusts the file
 * name, and the Cloudinary helpers guard the direct-upload path.
 */

function mp4(brand = "isom"): Uint8Array {
  const bytes = new Uint8Array(16);
  bytes.set([0x00, 0x00, 0x00, 0x18], 0);
  bytes.set([0x66, 0x74, 0x79, 0x70], 4); // "ftyp"
  bytes.set([...brand].map((c) => c.charCodeAt(0)), 8);
  return bytes;
}

describe("sniffVideo", () => {
  it("accepts an MP4 by its ftyp box", () => {
    expect(sniffVideo(mp4())).toEqual({
      mime: "video/mp4",
      extension: "mp4",
    });
  });

  it("accepts a QuickTime file by its brand", () => {
    expect(sniffVideo(mp4("qt  "))).toEqual({
      mime: "video/quicktime",
      extension: "mov",
    });
  });

  it("accepts a WebM by its EBML header", () => {
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x02]);
    expect(sniffVideo(webm)).toEqual({
      mime: "video/webm",
      extension: "webm",
    });
  });

  it("rejects an image, a text file and an empty buffer", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(sniffVideo(png)).toBeNull();
    expect(sniffVideo(new TextEncoder().encode("not a video"))).toBeNull();
    expect(sniffVideo(new Uint8Array(0))).toBeNull();
  });
});

describe("cloudinary helpers", () => {
  it("signs parameters the documented way (sorted, secret appended)", () => {
    expect(
      cloudinarySignature(
        { timestamp: "1700000000", folder: "gade/products" },
        "testsecret",
      ),
    ).toBe("bcfe71091707d95f952c0c7303dc292f8850a771");
  });

  it("only accepts delivery URLs from our own cloud", () => {
    expect(
      isOwnCloudinaryUrl(
        "https://res.cloudinary.com/py1ojmwl/video/upload/v1/gade/products/x.mp4",
        "py1ojmwl",
      ),
    ).toBe(true);
    expect(
      isOwnCloudinaryUrl(
        "https://res.cloudinary.com/someoneelse/video/upload/x.mp4",
        "py1ojmwl",
      ),
    ).toBe(false);
    expect(isOwnCloudinaryUrl("https://example.com/x.mp4", "py1ojmwl")).toBe(
      false,
    );
  });
});
