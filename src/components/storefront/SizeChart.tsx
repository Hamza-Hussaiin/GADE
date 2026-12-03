"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

/**
 * Size chart on the product page (owner request, 2026-12-03): the
 * chart shows inline, and selecting it opens the full chart as an
 * overlay ON THE SAME PAGE. It used to be a link that opened the
 * image in a new browser tab, which the owner asked to remove.
 * Escape, the Close button, or a tap on the dark surround closes it.
 */
export default function SizeChart({
  url,
  productName,
}: {
  url: string;
  productName: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open ]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 block w-full cursor-zoom-in"
        aria-label={`View the size chart for ${productName} full size`}
      >
        <Image
          src={url}
          alt={`Size chart for ${productName}`}
          width={1200}
          height={900}
          className="h-auto w-full border border-charcoal/15"
        />
      </button>
      <p className="pt-2 text-xs text-medium-grey">
        Select the chart to view it full size.
      </p>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Size chart for ${productName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="relative max-w-4xl"
            onClick={(event) => event.stopPropagation()}
          >
            <Image
              src={url}
              alt={`Size chart for ${productName}`}
              width={1600}
              height={1200}
              className="max-h-[85vh] w-auto bg-white object-contain"
            />
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute -top-3 -right-3 flex h-9 w-9 items-center justify-center bg-white text-lg leading-none text-black ring-1 ring-charcoal/30 transition-colors duration-200 hover:bg-black hover:text-white"
              aria-label="Close the size chart"
            >
              ×
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
