"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { CatalogVariant } from "@/server/services/catalog";
import { useCart } from "@/components/cart/use-cart";
import { buttonClass } from "@/components/forms";
import PriceDisplay from "@/components/storefront/PriceDisplay";

/**
 * Product purchase panel (M3, TRACK.md visitor flow step 4): colour
 * and size selectors driven by the variant matrix — sold-out sizes
 * are shown but disabled — quantity, live price for the selected
 * variant, and Add to Cart writing to the guest cart (capped by the
 * selected variant's stock).
 *
 * The selected colour is owned by ProductView (owner request,
 * 2026-12-03) so the gallery can follow it: picking a colour here
 * swaps the pictures on the left. The colour list is the product's
 * declared list (plus any variant colours), which can include a
 * colour that has no variants yet — it simply has nothing to buy
 * until a variant is added for it. A product with no variants at all
 * shows its colours for browsing and a plain not-available note
 * instead of a dead purchase panel.
 */
export default function ProductPurchase({
  variants,
  colours,
  colour,
  onColourChange,
  discountPercent = 0,
  showStockCount = false,
}: {
  variants: CatalogVariant[];
  colours: string[];
  colour: string | null;
  onColourChange: (colour: string | null) => void;
  /** Product discount percentage (owner request, 2026-12-18): the
   * price below shows the sale price, struck original and percent. */
  discountPercent?: number;
  /** Exact stock numbers are staff-only (owner request, 2026-12-04):
   * customers see a plain "In stock" with no count. */
  showStockCount?: boolean;
}) {
  const active = useMemo(
    () => variants.filter((variant) => variant.isActive),
    [variants],
  );
  const sizes = useMemo(
    () => [...new Set(active.map((v) => v.size).filter(Boolean))] as string[],
    [active],
  );

  const [sizeChoice, setSizeChoice] = useState<string | null>(() => {
    const first =
      active.find((variant) => variant.colour === colour && variant.stock > 0) ??
      active.find((variant) => variant.colour === colour) ??
      active.find((variant) => variant.stock > 0) ??
      active[0];
    return first?.size ?? null;
  });
  const [qty, setQty] = useState(1);
  const [addedId, setAddedId] = useState<string | null>(null);
  const cart = useCart();

  const variantFor = (forColour: string | null, forSize: string | null) =>
    active.find((v) => v.colour === forColour && v.size === forSize) ?? null;

  // The size in force: the shopper's choice when that combination
  // exists for the current colour; otherwise the colour's own first
  // size (in stock first). Derived during render, so a colour change
  // never leaves a stale size behind.
  const size =
    variantFor(colour, sizeChoice) !== null
      ? sizeChoice
      : (active.find((v) => v.colour === colour && v.stock > 0) ??
          active.find((v) => v.colour === colour))?.size ?? null;
  const selected = variantFor(colour, size);
  const added = selected !== null && addedId === selected.id;

  const pickSize = (next: string | null) => {
    setSizeChoice(next);
    setAddedId(null);
    if (!variantFor(colour, next)) {
      const fallback =
        active.find((v) => v.size === next && v.stock > 0) ??
        active.find((v) => v.size === next);
      if (fallback && fallback.colour !== colour) {
        onColourChange(fallback.colour);
      }
    }
  };

  const maxQty = selected ? Math.max(0, selected.stock) : 0;

  const colourFieldset =
    colours.length > 0 ? (
      <fieldset className="mt-5">
        <legend className="text-sm font-medium text-charcoal">Colour</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {colours.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onColourChange(option)}
              aria-pressed={colour === option}
              className={`min-h-11 border px-4 py-2 text-sm ${
                colour === option
                  ? "border-black bg-black text-white"
                  : "border-charcoal/40 bg-white text-charcoal hover:border-black"
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </fieldset>
    ) : null;

  if (active.length === 0) {
    return (
      <div>
        <p className="text-sm text-medium-grey">
          This product is not available to buy yet.
        </p>
        {colourFieldset}
      </div>
    );
  }

  return (
    <div>
      <p className="text-xl font-semibold text-black" aria-live="polite">
        {selected ? (
          <PriceDisplay
            originalPaisa={selected.pricePaisa}
            discountPercent={discountPercent}
            size="lg"
          />
        ) : (
          "…"
        )}
      </p>
      <p className="mt-1 text-sm text-medium-grey">
        {selected
          ? selected.stock > 0
            ? showStockCount
              ? `${selected.stock} in stock`
              : "In stock"
            : "Out of stock"
          : colour && !active.some((v) => v.colour === colour)
            ? "No sizes for this colour yet"
            : "Choose a colour and size"}
      </p>

      {colourFieldset}

      {sizes.length > 0 ? (
        <fieldset className="mt-5">
          <legend className="text-sm font-medium text-charcoal">Size</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {sizes.map((option) => {
              const variant = variantFor(colour, option);
              const soldOut = !variant || variant.stock === 0;
              return (
                <button
                  key={option}
                  type="button"
                  disabled={soldOut}
                  onClick={() => pickSize(option)}
                  aria-pressed={size === option}
                  className={`min-h-11 border px-4 py-2 text-sm ${
                    soldOut
                      ? "cursor-not-allowed border-charcoal/20 text-medium-grey line-through"
                      : size === option
                        ? "border-black bg-black text-white"
                        : "border-charcoal/40 bg-white text-charcoal hover:border-black"
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <div className="mt-6 flex flex-wrap items-end gap-4">
        <div>
          <label
            htmlFor="purchase-qty"
            className="block text-sm font-medium text-charcoal"
          >
            Quantity
          </label>
          <input
            id="purchase-qty"
            type="number"
            min={1}
            max={Math.max(1, maxQty)}
            value={qty}
            onChange={(event) =>
              setQty(Math.max(1, Math.floor(Number(event.target.value) || 1)))
            }
            className="mt-1 w-20 border border-charcoal/30 bg-white px-3 py-2.5 text-base text-charcoal sm:text-sm"
          />
        </div>
        <button
          type="button"
          disabled={!selected || selected.stock === 0}
          onClick={() => {
            if (!selected) return;
            cart.add(selected.id, qty, selected.stock);
            setAddedId(selected.id);
          }}
          className={`${buttonClass} flex-1 text-center sm:flex-none`}
        >
          Add to cart
        </button>
      </div>
      {added && selected ? (
        <p className="mt-3 text-sm text-charcoal" role="status">
          Added to your cart.{" "}
          <Link href="/cart" className="font-semibold text-black transition-opacity duration-200 hover:opacity-70">
            View cart
          </Link>
        </p>
      ) : null}
    </div>
  );
}
