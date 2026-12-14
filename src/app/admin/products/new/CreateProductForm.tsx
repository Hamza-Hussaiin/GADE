"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { buttonClass, formErrorClass } from "@/components/forms";
import {
  MAX_TOTAL_BYTES,
  SUPPORTED_PICTURE_TYPES,
  TARGET_TOTAL_BYTES,
  shrinkPicture,
} from "@/components/shrink-picture";

/**
 * The live host accepts only a few megabytes in one request, while a
 * normal phone picture can be several megabytes by itself. When the
 * selected pictures are large in total, this form makes web sized
 * copies in the browser first (see @/components/shrink-picture).
 * Small submissions are sent untouched.
 */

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
        if (!SUPPORTED_PICTURE_TYPES.has(file.type)) {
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
