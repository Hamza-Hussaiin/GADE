"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { buttonClass, formErrorClass } from "@/components/forms";

/**
 * The live host accepts only a few megabytes in one request, while a
 * normal phone picture can be several megabytes by itself. Sending
 * the originals together therefore failed before the server action
 * could validate anything and landed the owner on the error page.
 *
 * When the selected pictures are large in total, this form makes
 * web sized copies in the browser first. The server still sniffs and
 * strips every file exactly as before. Small submissions are sent
 * untouched, so ordinary pictures keep their original quality.
 */
const MAX_TOTAL_BYTES = Math.floor(3.9 * 1024 * 1024);
const TARGET_TOTAL_BYTES = Math.floor(3.7 * 1024 * 1024);
const MAX_DIMENSION = 1800;
const SUPPORTED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

function canvasBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

async function shrinkPicture(file: File, budget: number): Promise<File> {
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

export default function CreateProductForm({
  action,
  children,
}: {
  action: (formData: FormData) => Promise<void>;
  children: ReactNode;
}) {
  const prepared = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function preparePictures(event: FormEvent<HTMLFormElement>) {
    if (prepared.current) return;

    const form = event.currentTarget;
    const inputs = Array.from(
      form.querySelectorAll<HTMLInputElement>('input[type="file"]'),
    ).filter((input) => input.files && input.files.length > 0);
    const total = inputs.reduce(
      (sum, input) => sum + (input.files?.[0]?.size ?? 0),
      0,
    );
    if (total <= MAX_TOTAL_BYTES) return;

    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      const budget = Math.floor(TARGET_TOTAL_BYTES / inputs.length);
      for (const input of inputs) {
        const file = input.files?.[0];
        if (!file || file.size <= budget) continue;
        if (!SUPPORTED_TYPES.has(file.type)) {
          throw new Error("unsupported");
        }
        const smaller = await shrinkPicture(file, budget);
        const transfer = new DataTransfer();
        transfer.items.add(smaller);
        input.files = transfer.files;
      }

      const preparedTotal = inputs.reduce(
        (sum, input) => sum + (input.files?.[0]?.size ?? 0),
        0,
      );
      if (preparedTotal > MAX_TOTAL_BYTES) {
        setError(
          "These pictures are still too large to send together. Remove some pictures or use smaller copies, then try again. The whole form must stay under 4 MB on the live site.",
        );
        setBusy(false);
        return;
      }

      prepared.current = true;
      form.requestSubmit();
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message === "unsupported"
          ? "One picture is not a PNG, JPEG or WebP file. Replace it and try again."
          : "The pictures could not be prepared for upload. Use smaller copies of the pictures and try again.",
      );
      setBusy(false);
    }
  }

  return (
    <form
      action={action}
      encType="multipart/form-data"
      className="mt-8 flex flex-col gap-8"
      onSubmit={preparePictures}
    >
      {children}
      {error ? (
        <p className={formErrorClass} role="alert">
          {error}
        </p>
      ) : null}
      <div>
        <button type="submit" className={buttonClass} disabled={busy}>
          {busy ? "Preparing pictures..." : "Create product"}
        </button>
      </div>
    </form>
  );
}
