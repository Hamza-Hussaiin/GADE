"use client";

import { useState } from "react";
import Image from "next/image";
import type { CatalogImage } from "@/server/services/catalog";

/**
 * Product gallery (M3): first image is the main view; thumbnails swap
 * it. A product video (owner request, 2026-12-03) rides along as the
 * last slide: the main view becomes a player and the thumbnail is a
 * play button. With no media at all, a monochrome placeholder block
 * is shown.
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

  if (!main && !videoUrl) {
    return (
      <div className="flex aspect-[4/5] items-center justify-center bg-light-grey">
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
      <div className="relative aspect-[4/5] overflow-hidden bg-light-grey">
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
            src={main.url}
            alt={main.alt}
            fill
            priority
            className="object-cover"
            sizes="(max-width: 1024px) 100vw, 50vw"
          />
        ) : null}
      </div>
      {slideCount > 1 ? (
        <ul className="mt-3 flex gap-3" aria-label="Product photos">
          {images.map((image, index) => (
            <li key={image.id}>
              <button
                type="button"
                onClick={() => setSelected(index)}
                aria-label={`Show photo ${index + 1}: ${image.alt}`}
                aria-pressed={index === selected}
                className={`relative block h-20 w-20 bg-light-grey ${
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
                className={`flex h-20 w-20 items-center justify-center bg-black ${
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
