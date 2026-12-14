"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { formErrorClass, inputClass, labelClass } from "@/components/forms";
import { StarIcon } from "@/components/icons";
import {
  MAX_TOTAL_BYTES,
  SUPPORTED_PICTURE_TYPES,
  TARGET_TOTAL_BYTES,
  shrinkPicture,
} from "@/components/shrink-picture";

const RATING_WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

/**
 * Review form (FR-REV-1..3, owner change 2026-12-15). Any signed-in
 * customer may review any product; submitting again edits their
 * review in place. The rating is a star selector (owner polish
 * 2026-12-15): five stars left to right over real radio inputs, so
 * keyboard and screen reader behaviour stays native.
 *
 * Review photos get the same browser preparation as product
 * pictures: a normal phone photo can be several megabytes, and the
 * live host accepts only a few megabytes in one request, so sending
 * originals could land the customer on the error page before the
 * server action ran. Large selections are shrunk to web sized
 * copies first; small submissions are sent untouched. The server
 * still sniffs and strips every file.
 */
export default function ReviewForm({
  action,
  productId,
  slug,
  ownReview,
}: {
  action: (formData: FormData) => Promise<void>;
  productId: string;
  slug: string;
  ownReview: { rating: number; body: string; photoUrls: string[] } | null;
}) {
  const prepared = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Star selector state. The radios underneath keep the original
  // name and values, so the server action contract is unchanged;
  // the stars are only the visual layer. Hovering previews the fill
  // and the word, leaving restores the chosen rating. The radios
  // stay uncontrolled so a tap that lands before hydration still
  // counts; the mount effect below syncs the visual state from
  // whichever radio the browser has checked.
  const [rating, setRating] = useState(ownReview?.rating ?? 0);
  const [hovered, setHovered] = useState(0);
  const shownRating = hovered || rating;

  useEffect(() => {
    const checked = formRef.current?.querySelector<HTMLInputElement>(
      'input[name="rating"]:checked',
    );
    if (checked) setRating(Number(checked.value));
  }, []);

  async function preparePhotos(event: FormEvent<HTMLFormElement>) {
    if (prepared.current) return;

    const form = event.currentTarget;
    const input = form.querySelector<HTMLInputElement>("#review-photos");
    const files = input?.files ? Array.from(input.files) : [];
    const total = files.reduce((sum, file) => sum + file.size, 0);
    if (!input || total <= MAX_TOTAL_BYTES) return;

    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      const budget = Math.floor(TARGET_TOTAL_BYTES / files.length);
      const preparedFiles: File[] = [];
      for (const file of files) {
        if (file.size <= budget) {
          preparedFiles.push(file);
          continue;
        }
        if (!SUPPORTED_PICTURE_TYPES.has(file.type)) {
          throw new Error("unsupported");
        }
        preparedFiles.push(await shrinkPicture(file, budget));
      }

      const preparedTotal = preparedFiles.reduce(
        (sum, file) => sum + file.size,
        0,
      );
      if (preparedTotal > MAX_TOTAL_BYTES) {
        setError(
          "These photos are still too large to send together. Remove some photos or use smaller copies, then try again. The whole form must stay under 4 MB on the live site.",
        );
        setBusy(false);
        return;
      }

      const transfer = new DataTransfer();
      for (const file of preparedFiles) transfer.items.add(file);
      input.files = transfer.files;

      prepared.current = true;
      form.requestSubmit();
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message === "unsupported"
          ? "One photo is not a PNG, JPEG or WebP file. Replace it and try again."
          : "The photos could not be prepared for upload. Use smaller copies of the photos and try again.",
      );
      setBusy(false);
    }
  }

  return (
    <form
      ref={formRef}
      action={action}
      encType="multipart/form-data"
      className="mt-6 border border-charcoal/20 bg-white p-5"
      onSubmit={preparePhotos}
    >
      <h3 className="text-base font-bold text-black">
        {ownReview ? "Edit your review" : "Write a review"}
      </h3>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="slug" value={slug} />
      <fieldset className="mt-4">
        <legend className={labelClass}>Your rating</legend>
        <div className="mt-1 flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
          <div
            className="flex items-center"
            onMouseLeave={() => setHovered(0)}
          >
            {[1, 2, 3, 4, 5].map((value) => (
              <label
                key={value}
                className="group relative flex h-11 w-11 cursor-pointer items-center justify-center"
                onMouseEnter={() => setHovered(value)}
              >
                <input
                  type="radio"
                  name="rating"
                  value={value}
                  required
                  defaultChecked={ownReview?.rating === value}
                  onChange={() => {
                    setRating(value);
                    setHovered(0);
                  }}
                  onClick={() => setRating(value)}
                  aria-label={value === 1 ? "1 star" : `${value} stars`}
                  className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
                <span className="pointer-events-none flex items-center justify-center rounded-full peer-focus-visible:ring-2 peer-focus-visible:ring-black peer-focus-visible:ring-offset-2">
                  <StarIcon
                    filled={value <= shownRating}
                    className={`h-7 w-7 transition duration-150 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${
                      value <= shownRating
                        ? "text-black"
                        : "text-medium-grey"
                    }`}
                  />
                </span>
              </label>
            ))}
          </div>
          <span
            aria-live="polite"
            className={`text-sm ${
              shownRating
                ? "font-medium text-black"
                : "text-medium-grey"
            }`}
          >
            {shownRating ? RATING_WORDS[shownRating] : "Select a rating"}
          </span>
        </div>
      </fieldset>
      <div className="mt-4">
        <label htmlFor="review-body" className={labelClass}>
          Your review (optional)
        </label>
        <textarea
          id="review-body"
          name="body"
          rows={4}
          maxLength={1000}
          defaultValue={ownReview?.body ?? ""}
          className={inputClass}
          placeholder="How is the fit, the fabric, the quality?"
        />
      </div>
      {ownReview && ownReview.photoUrls.length > 0 ? (
        <div className="mt-4">
          <p className={labelClass}>Your current photos</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {ownReview.photoUrls.map((url) => (
              <div key={url} className="relative h-20 w-20 bg-light-grey">
                <Image
                  src={url}
                  alt="Photo on your review"
                  fill
                  className="object-cover"
                  sizes="80px"
                />
              </div>
            ))}
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-charcoal">
            <input
              type="checkbox"
              name="removePhotos"
              value="true"
              className="h-4 w-4 accent-black"
            />
            Remove my current photos
          </label>
          <p className="mt-1 text-xs text-medium-grey">
            Adding new photos below replaces your current ones.
          </p>
        </div>
      ) : null}
      <div className="mt-4">
        <label htmlFor="review-photos" className={labelClass}>
          Photos (up to 3, optional)
        </label>
        <input
          id="review-photos"
          name="photos"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className={inputClass}
        />
      </div>
      {error ? (
        <p className={`${formErrorClass} mt-4`} role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="mt-5 bg-black px-6 py-3 text-xs font-semibold tracking-[0.18em] text-white uppercase transition-opacity duration-200 hover:opacity-85 disabled:opacity-50"
      >
        {busy
          ? "Preparing photos..."
          : ownReview
            ? "Update review"
            : "Submit review"}
      </button>
    </form>
  );
}
