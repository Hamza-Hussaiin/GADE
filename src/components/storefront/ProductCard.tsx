"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  productOriginalPricePaisa,
  productStock,
  type CatalogProduct,
  type CatalogVariant,
} from "@/server/services/catalog-types";
import {
  effectiveColours,
  picturesForColour,
  variantsForColour,
} from "@/lib/card-colours";
import { useCart } from "@/components/cart/use-cart";
import { BagIcon, CheckIcon } from "@/components/icons";
import Stars from "@/components/Stars";
import PriceDisplay from "@/components/storefront/PriceDisplay";

/**
 * Storefront product card with quick add (owner request 2026-11-29,
 * after a reference card he shared):
 * - Hovering the picture reveals an Add to Basket bar (a round bag
 *   button on small screens, where there is no hover).
 * - The bar opens a size strip; picking a size adds that variant to
 *   the basket straight from the card.
 * - Colour swatches (the colour's own photo as the swatch) swap the
 *   card picture without opening the product page.
 * - Per colour, picture 1 is the front and picture 2 the back: with a
 *   back picture, hover crossfades to it; front only keeps the zoom.
 */
export default function ProductCard({
  product,
  rating,
}: {
  product: CatalogProduct;
  /**
   * Published review average and count (owner request 2026-12-18).
   * Shown as black stars with the count in brackets below the price.
   * Absent or zero count renders nothing: no empty stars and no
   * "no reviews" wording, the card stays exactly as before.
   */
  rating?: { average: number; count: number } | null;
}) {
  const { add } = useCart();
  // The product's declared colours first (the admin's list), then any
  // variant colours — the same list the product page shows.
  const colours = effectiveColours(product);
  const [colour, setColour] = useState<string | null>(colours[0] ?? null);
  const [mode, setMode] = useState<"idle" | "sizes" | "added">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const soldOut = productStock(product) === 0;
  const { front, back } = picturesForColour(product.images, colour);
  const colourVariants = variantsForColour(product.variants, colour);
  const colourPrice =
    colourVariants.length > 0
      ? Math.min(...colourVariants.map((variant) => variant.pricePaisa))
      : productOriginalPricePaisa(product);
  const oneSize =
    colourVariants.length === 1 && colourVariants[0].size === null;

  function addToBasket(variant: CatalogVariant) {
    add(variant.id, 1, variant.stock);
    setMode("added");
    timer.current = setTimeout(() => setMode("idle"), 1600);
  }

  function openQuickAdd() {
    if (oneSize) {
      addToBasket(colourVariants[0]);
      return;
    }
    setMode("sizes");
  }

  const barClass =
    "absolute inset-x-0 bottom-0 bg-white/95 backdrop-blur-[2px] transition-transform duration-200";

  return (
    <div className="group flex h-full flex-col">
      <div className="group/image relative aspect-[4/5] overflow-hidden bg-light-grey">
        <Link
          href={`/shop/${product.slug}`}
          className="absolute inset-0"
          aria-label={`View ${product.name} at GADE`}
        >
          {front ? (
            <>
              <Image
                key={front.url}
                src={front.url}
                alt={
                  front.alt?.trim() ||
                  `${product.name}${colour ? ` in ${colour}` : ""} by GADE`
                }
                fill
                className={
                  back
                    ? "fade-in object-cover"
                    : "fade-in object-cover transition-transform duration-200 group-hover/image:scale-[1.04]"
                }
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              />
              {back ? (
                <Image
                  key={back.url}
                  src={back.url}
                  alt=""
                  fill
                  aria-hidden="true"
                  className="object-cover opacity-0 transition-opacity duration-200 group-hover/image:opacity-100"
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                />
              ) : null}
            </>
          ) : (
            <span className="flex h-full w-full items-center justify-center" aria-hidden="true">
              <span className="text-6xl font-extrabold tracking-tight text-charcoal/30 uppercase">
                {product.name.charAt(0)}
              </span>
            </span>
          )}
        </Link>

        {soldOut ? (
          <span className="absolute top-2 left-2 z-10 bg-black px-2 py-1 text-[11px] font-medium tracking-wide text-white uppercase">
            Sold out
          </span>
        ) : null}

        {!soldOut ? (
          <>
            {/* Desktop: bar slides up on hover or keyboard focus */}
            <div
              className={`${barClass} z-10 hidden sm:block ${
                mode === "idle"
                  ? "translate-y-full group-hover:translate-y-0 group-focus-within:translate-y-0"
                  : "translate-y-0"
              }`}
            >
              <QuickAddBar
                mode={mode}
                variants={colourVariants}
                onOpen={openQuickAdd}
                onPick={addToBasket}
                onCancel={() => setMode("idle")}
              />
            </div>
            {/* Small screens: round bag button, panel over the picture bottom */}
            {mode === "idle" ? (
              <button
                type="button"
                onClick={openQuickAdd}
                aria-label={`Add ${product.name} to basket`}
                className="absolute right-2 bottom-2 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-charcoal/15 bg-white text-black transition-transform duration-200 active:scale-95 sm:hidden"
              >
                <BagIcon className="h-5 w-5" />
              </button>
            ) : (
              <div className={`${barClass} z-20 sm:hidden`}>
                <QuickAddBar
                  mode={mode}
                  variants={colourVariants}
                  onOpen={openQuickAdd}
                  onPick={addToBasket}
                  onCancel={() => setMode("idle")}
                />
              </div>
            )}
          </>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-0.5 pt-3 sm:pt-4">
        <p className="text-[10px] font-semibold tracking-[0.22em] text-medium-grey uppercase">
          {product.category.name}
        </p>
        <h3 className="text-sm font-medium text-black">
          <Link
            href={`/shop/${product.slug}`}
            className="transition-opacity duration-200 hover:opacity-70"
          >
            {product.name}
          </Link>
        </h3>
        <p className="pt-1.5 text-sm text-charcoal">
          {colourPrice !== null ? (
            <PriceDisplay
              originalPaisa={colourPrice}
              discountPercent={product.discountPercent}
            />
          ) : (
            "Unavailable"
          )}
        </p>
        {rating && rating.count > 0 ? (
          <p className="flex items-center gap-1.5 pt-1">
            <Stars
              rating={rating.average}
              starClassName="h-3.5 w-3.5"
              ariaLabel={`Rated ${rating.average.toFixed(1)} out of 5 from ${rating.count} ${rating.count === 1 ? "review" : "reviews"}`}
            />
            <span aria-hidden="true" className="text-xs text-medium-grey">
              ({rating.count})
            </span>
          </p>
        ) : null}
        {colours.length > 1 ? (
          <div className="mt-2">
            <div
              className="flex items-center gap-1.5"
              role="group"
              aria-label={`Colour for ${product.name}`}
            >
              {colours.map((option) => {
                const swatch = picturesForColour(product.images, option).front;
                const selected = option === colour;
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`Show ${product.name} in ${option}`}
                    title={option}
                    onClick={() => {
                      setColour(option);
                      setMode("idle");
                    }}
                    className={`relative h-8 w-8 overflow-hidden bg-light-grey transition-shadow duration-200 ${
                      selected
                        ? "ring-2 ring-black ring-offset-2 ring-offset-white"
                        : "ring-1 ring-charcoal/25 hover:ring-black"
                    }`}
                  >
                    {swatch ? (
                      <Image
                        src={swatch.url}
                        alt=""
                        fill
                        className="object-cover"
                        sizes="28px"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-charcoal">
                        {option.charAt(0)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] tracking-[0.14em] text-medium-grey uppercase">
              {colour}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function QuickAddBar({
  mode,
  variants,
  onOpen,
  onPick,
  onCancel,
}: {
  mode: "idle" | "sizes" | "added";
  variants: CatalogVariant[];
  onOpen: () => void;
  onPick: (variant: CatalogVariant) => void;
  onCancel: () => void;
}) {
  if (mode === "added") {
    return (
      <p
        className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold tracking-[0.16em] text-black uppercase"
        role="status"
      >
        <CheckIcon className="h-4 w-4" />
        Added to basket
      </p>
    );
  }
  if (mode === "sizes") {
    return (
      <div className="px-3 py-2">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-black uppercase">
            Select size
          </p>
          <button
            type="button"
            onClick={onCancel}
            className="text-[11px] font-medium tracking-[0.12em] text-medium-grey uppercase transition-colors duration-200 hover:text-black"
          >
            Cancel
          </button>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1" role="group" aria-label="Sizes">
          {variants.map((variant) => {
            const out = variant.stock <= 0;
            return (
              <button
                key={variant.id}
                type="button"
                disabled={out}
                onClick={() => onPick(variant)}
                aria-label={`Add size ${variant.size ?? "One size"} to basket`}
                className={
                  out
                    ? "min-h-10 min-w-10 px-2 py-2 text-center text-sm text-medium-grey line-through"
                    : "min-h-10 min-w-10 px-2 py-2 text-center text-sm font-semibold text-black transition-colors duration-200 hover:bg-black hover:text-white"
                }
              >
                {variant.size ?? "One size"}
              </button>
            );
          })}
        </div>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center justify-center gap-2 px-3 py-2 text-xs font-semibold tracking-[0.16em] text-black uppercase transition-colors duration-200 hover:bg-black hover:text-white"
    >
      <BagIcon className="h-4 w-4" />
      Add to Basket
    </button>
  );
}
