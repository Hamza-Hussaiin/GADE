"use client";

import { useState } from "react";
import Image from "next/image";
import type { CatalogImage } from "@/server/services/catalog";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/icons";

/**
 * Product gallery (M3): first image is the main view; thumbnails swap
 * it. A product video (owner request, 2026-12-03) rides along as the
 * last slide: the main view becomes a player and the thumbnail is a
 * play button. With no media at all, a monochrome placeholder block
 * is shown. Previous/next arrows sit on the main picture (owner
 * request, 2026-12-03) and cycle through every slide, wrapping
 * around at both ends.
 */
export default function ProductGallery({
  images,
  productName,
  videoUrl,
}: {
  images: CatalogImage[];
  productName: string;
  videoUrl?: string | null;
}) {
  const [selected, setSelected] = useState(0);
  const main = images[selected];
  const onVideo = Boolean(videoUrl) && selected >= images.length;
  const slideCount = images.length + (videoUrl ? 1 : 0);
  const goPrevious = () =>
    setSelected((current) => (current - 1 + slideCount) % slideCount);
  const goNext = () =>
    setSelected((current) => (current + 1) % slideCount);
  const arrowClass =
    "absolute top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-charcoal/15 bg-white/90 text-black backdrop-blur-[2px] transition-colors duration-200 hover:bg-black hover:text-white sm:h-10 sm:w-10";

  if (!main && !videoUrl) {
    return (
      <div className="flex aspect-square items-center justify-center bg-light-grey sm:aspect-[4/5]">
        <span
          aria-hidden="true"
          className="text-8xl font-extrabold tracking-tight text-charcoal/30 uppercase"
        >
          {productName.charAt(0)}
        </span>
        <span className="sr-only">No photo yet for {productName}</span>
      </div>
    );
  }

  return (
    <div>
      <div className="relative aspect-square overflow-hidden bg-light-grey sm:aspect-[4/5]">
        {onVideo ? (
          <video
            key={videoUrl}
            src={videoUrl ?? undefined}
            controls
            playsInline
            preload="metadata"
            className="h-full w-full bg-black object-contain"
            aria-label={`Video of ${productName}`}
          />
        ) : main ? (
          <Image
            key={main.url}
            src={main.url}
            alt={main.alt?.trim() || `${productName} by GADE`}
            fill
            priority
            className="fade-in object-cover"
            sizes="(max-width: 1024px) 100vw, 50vw"
          />
        ) : null}
        {slideCount > 1 ? (
          <>
            <button
              type="button"
              onClick={goPrevious}
              aria-label="Previous photo"
              className={`${arrowClass} left-3`}
            >
              <ArrowLeftIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next photo"
              className={`${arrowClass} right-3`}
            >
              <ArrowRightIcon className="h-4 w-4" />
            </button>
          </>
        ) : null}
      </div>
      {slideCount > 1 ? (
        <ul className="mt-3 flex gap-2.5 sm:gap-3" aria-label="Product photos">
          {images.map((image, index) => (
            <li key={image.id}>
              <button
                type="button"
                onClick={() => setSelected(index)}
                aria-label={`Show photo ${index + 1}: ${image.alt?.trim() || productName}`}
                aria-pressed={index === selected}
                className={`relative block h-16 w-16 bg-light-grey sm:h-20 sm:w-20 ${
                  index === selected
                    ? "outline-2 outline-black"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                <Image
                  src={image.url}
                  alt=""
                  fill
                  className="object-cover"
                  sizes="80px"
                />
              </button>
            </li>
          ))}
          {videoUrl ? (
            <li>
              <button
                type="button"
                onClick={() => setSelected(images.length)}
                aria-label="Play the product video"
                aria-pressed={onVideo}
                className={`flex h-16 w-16 items-center justify-center bg-black sm:h-20 sm:w-20 ${
                  onVideo
                    ? "outline-2 outline-black"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-8 w-8 fill-white"
                >
                  <path d="M8 5.5v13l11-6.5z" />
                </svg>
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
