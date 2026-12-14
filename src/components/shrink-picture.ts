/**
 * Browser-side picture preparation for upload forms.
 *
 * The live host accepts only a few megabytes in one request, while a
 * normal phone picture can be several megabytes by itself. Sending
 * the originals together therefore fails before the server action
 * can validate anything and lands the visitor on the error page
 * (product creation, 2026-12-13; review photos, 2026-12-15).
 *
 * When the selected pictures are large in total, forms make web
 * sized copies in the browser first. The server still sniffs and
 * strips every file exactly as before. Small submissions are sent
 * untouched, so ordinary pictures keep their original quality.
 */
export const MAX_TOTAL_BYTES = Math.floor(3.9 * 1024 * 1024);
export const TARGET_TOTAL_BYTES = Math.floor(3.7 * 1024 * 1024);
const MAX_DIMENSION = 1800;
export const SUPPORTED_PICTURE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

function canvasBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** A web sized copy of one picture, aiming at the byte budget. */
export async function shrinkPicture(file: File, budget: number): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    bitmap = await createImageBitmap(file);
  }

  try {
    let scale = Math.min(
      1,
      MAX_DIMENSION / Math.max(bitmap.width, bitmap.height),
    );
    let quality = 0.84;
    let smallest: Blob | null = null;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      if (Math.max(bitmap.width, bitmap.height) * scale < 480) break;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) break;
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      let blob = await canvasBlob(canvas, "image/webp", quality);
      if (!blob || blob.type !== "image/webp") {
        blob = await canvasBlob(canvas, "image/jpeg", quality);
      }
      if (!blob) break;
      if (!smallest || blob.size < smallest.size) smallest = blob;
      if (blob.size <= budget) {
        const extension = blob.type === "image/webp" ? "webp" : "jpg";
        const base = file.name.replace(/\.[^.]+$/, "") || "picture";
        return new File([blob], `${base}.${extension}`, {
          type: blob.type,
          lastModified: file.lastModified,
        });
      }

      const shrinkBy = Math.min(
        0.9,
        Math.max(0.45, Math.sqrt(budget / blob.size) * 0.94),
      );
      scale *= shrinkBy;
      quality = Math.max(0.52, quality - 0.07);
    }

    if (smallest && smallest.size < file.size) {
      const extension = smallest.type === "image/webp" ? "webp" : "jpg";
      const base = file.name.replace(/\.[^.]+$/, "") || "picture";
      return new File([smallest], `${base}.${extension}`, {
        type: smallest.type,
        lastModified: file.lastModified,
      });
    }
    return file;
  } finally {
    bitmap.close();
  }
}
