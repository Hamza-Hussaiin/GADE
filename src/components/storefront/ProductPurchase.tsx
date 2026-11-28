"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { CatalogVariant } from "@/server/services/catalog";
import { formatPKR } from "@/lib/money";
import { useCart } from "@/components/cart/use-cart";
import { buttonClass } from "@/components/forms";

/**
 * Product purchase panel (M3, TRACK.md visitor flow step 4): colour
 * and size selectors driven by the variant matrix — sold-out sizes
 * are shown but disabled — quantity, live price for the selected
 * variant, and Add to Cart writing to the guest cart (capped by the
 * selected variant's stock).
 */
export default function ProductPurchase({
  variants,
}: {
  variants: CatalogVariant[];
}) {
  const active = useMemo(
    () => variants.filter((variant) => variant.isActive),
    [variants],
  );
  const colours = useMemo(
    () => [...new Set(active.map((v) => v.colour).filter(Boolean))] as string[],
    [active],
  );
  const sizes = useMemo(
    () => [...new Set(active.map((v) => v.size).filter(Boolean))] as string[],
    [active],
  );

  const firstAvailable =
    active.find((variant) => variant.stock > 0) ?? active[0];
  const [colour, setColour] = useState<string | null>(
    firstAvailable?.colour ?? null,
  );
  const [size, setSize] = useState<string | null>(firstAvailable?.size ?? null);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const cart = useCart();

  const selected =
    active.find((v) => v.colour === colour && v.size === size) ?? null;

  const variantFor = (nextColour: string | null, nextSize: string | null) =>
    active.find((v) => v.colour === nextColour && v.size === nextSize) ?? null;

  const pickColour = (next: string | null) => {
    setColour(next);
    setAdded(false);
    // Keep the size if that combination exists, else jump to any
    // in-stock combination for the new colour.
    if (!variantFor(next, size)) {
      const fallback =
        active.find((v) => v.colour === next && v.stock > 0) ??
        active.find((v) => v.colour === next);
      setSize(fallback?.size ?? null);
    }
  };

  const pickSize = (next: string | null) => {
    setSize(next);
    setAdded(false);
    if (!variantFor(colour, next)) {
      const fallback =
        active.find((v) => v.size === next && v.stock > 0) ??
        active.find((v) => v.size === next);
      setColour(fallback?.colour ?? null);
    }
  };

  const maxQty = selected ? Math.max(0, selected.stock) : 0;

  return (
    <div>
      <p className="text-xl font-semibold text-black" aria-live="polite">
        {selected ? formatPKR(selected.pricePaisa) : "…"}
      </p>
      <p className="mt-1 text-sm text-medium-grey">
        {selected
          ? selected.stock > 0
            ? `${selected.stock} in stock`
            : "Out of stock"
          : "Choose a colour and size"}
      </p>

      {colours.length > 0 ? (
        <fieldset className="mt-5">
          <legend className="text-sm font-medium text-charcoal">Colour</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {colours.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => pickColour(option)}
                aria-pressed={colour === option}
                className={`border px-4 py-2 text-sm ${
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
      ) : null}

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
                  className={`border px-4 py-2 text-sm ${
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
            className="mt-1 w-24 border border-charcoal/30 bg-white px-3 py-2 text-sm text-charcoal"
          />
        </div>
        <button
          type="button"
          disabled={!selected || selected.stock === 0}
          onClick={() => {
            if (!selected) return;
            cart.add(selected.id, qty, selected.stock);
            setAdded(true);
          }}
          className={buttonClass}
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
