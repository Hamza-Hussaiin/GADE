"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { VariantDetail } from "@/server/services/catalog";
import { formatPKR } from "@/lib/money";
import { useCart } from "@/components/cart/use-cart";
import { buttonClass } from "@/components/forms";
import { validateCartAction } from "./actions";
import PriceDisplay from "@/components/storefront/PriceDisplay";

type Line = VariantDetail & { qty: number };

/**
 * Guest cart page (M3, TRACK.md visitor flow step 5). Line items are
 * resolved against the server on load (current price + stock — the
 * browser's numbers are never trusted), quantities can be edited
 * (capped by live stock) and lines removed. Proceed to Checkout sends
 * guests to login with `next=/checkout` (checkout itself is M4);
 * signed-in customers go straight there.
 */
export default function CartPage() {
  const cart = useCart();
  const [lines, setLines] = useState<Line[] | null>(null);
  const [canSeeStock, setCanSeeStock] = useState(false);

  // Re-validate against the server whenever the cart changes —
  // price and stock shown here are always the server's current truth.
  const cartItems = cart.items;
  useEffect(() => {
    if (!cart.ready || cartItems.length === 0) return;
    let cancelled = false;
    void validateCartAction(cartItems).then((resolved) => {
      if (!cancelled) {
        setLines(resolved.lines);
        setCanSeeStock(resolved.canSeeStock);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cart.ready, cartItems]);

  const cartEmpty = cart.ready && cart.items.length === 0;

  const subtotal = (lines ?? []).reduce(
    (sum, line) =>
      line.available ? sum + line.pricePaisa * Math.min(line.qty, line.stock) : sum,
    0,
  );

  return (
    <div>
      <p className="text-[11px] font-semibold tracking-[0.3em] text-medium-grey uppercase">
        GADE · Your bag
      </p>
      <h1 className="mt-1 text-[26px] font-extrabold tracking-tight text-black sm:text-4xl">
        Your cart
      </h1>

      {cartEmpty ? (
        <div className="mt-8 border border-charcoal/20 bg-white px-4 py-8 text-center">
          <p className="text-sm text-charcoal">Your cart is empty.</p>
          <Link href="/shop" className={`${buttonClass} mt-4`}>
            Continue shopping
          </Link>
        </div>
      ) : !cart.ready || lines === null ? (
        <p className="mt-8 text-sm text-medium-grey">Loading your cart…</p>
      ) : (
        <div className="mt-6 grid gap-5 sm:mt-8 lg:grid-cols-[1fr_320px] lg:gap-8">
          <ul className="flex flex-col gap-3 sm:gap-4">
            {lines.map((line) => {
              const overStock = line.qty > line.stock;
              return (
                <li
                  key={line.variantId}
                  className="flex gap-3 border border-charcoal/20 bg-white p-3 sm:gap-4 sm:p-4"
                >
                  <div className="relative h-20 w-20 shrink-0 bg-light-grey sm:h-24 sm:w-24">
                    {line.imageUrl ? (
                      <Image
                        src={line.imageUrl}
                        alt=""
                        fill
                        className="object-cover"
                        sizes="96px"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex h-full w-full items-center justify-center text-3xl font-extrabold text-charcoal/30 uppercase"
                      >
                        {line.productName.charAt(0)}
                      </span>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        {line.productSlug ? (
                          <Link
                            href={`/shop/${line.productSlug}`}
                            className="text-sm font-semibold text-black transition-opacity duration-200 hover:opacity-70"
                          >
                            {line.productName}
                          </Link>
                        ) : (
                          <span className="text-sm font-semibold text-black">
                            {line.productName}
                          </span>
                        )}
                        <p className="text-xs text-medium-grey">
                          {line.sku}
                          {line.size ? ` · Size ${line.size}` : ""}
                          {line.colour ? ` · ${line.colour}` : ""}
                        </p>
                      </div>
                      <p className="text-sm font-medium text-black">
                        <PriceDisplay
                          originalPaisa={line.originalPricePaisa}
                          discountPercent={line.discountPercent}
                          qty={Math.min(line.qty, line.stock)}
                        />
                      </p>
                    </div>
                    {!line.available ? (
                      <p className="mt-2 text-sm text-charcoal" role="alert">
                        This item is no longer available. Please remove it.
                      </p>
                    ) : line.stock === 0 ? (
                      <p className="mt-2 text-sm text-charcoal" role="alert">
                        Out of stock. Please remove it to continue.
                      </p>
                    ) : overStock ? (
                      <p className="mt-2 text-sm text-charcoal" role="alert">
                        {canSeeStock
                          ? `Only ${line.stock} in stock. Quantity adjusted in the total.`
                          : "More than we have in stock. Quantity adjusted in the total."}
                      </p>
                    ) : null}
                    <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-3 sm:gap-3">
                      <label
                        htmlFor={`qty-${line.variantId}`}
                        className="text-sm text-charcoal"
                      >
                        Qty
                      </label>
                      <input
                        id={`qty-${line.variantId}`}
                        type="number"
                        min={1}
                        max={Math.max(1, line.stock)}
                        value={line.qty}
                        onChange={(event) => {
                          const value = Math.floor(
                            Number(event.target.value) || 0,
                          );
                          cart.setQuantity(line.variantId, value, line.stock);
                          setLines((current) =>
                            (current ?? []).map((entry) =>
                              entry.variantId === line.variantId
                                ? {
                                    ...entry,
                                    qty: Math.min(
                                      Math.max(0, value),
                                      entry.stock,
                                    ),
                                  }
                                : entry,
                            ),
                          );
                        }}
                        className="w-16 border border-charcoal/30 bg-white px-2 py-2.5 text-base text-charcoal sm:text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          cart.remove(line.variantId);
                          setLines((current) =>
                            (current ?? []).filter(
                              (entry) => entry.variantId !== line.variantId,
                            ),
                          );
                        }}
                        className="inline-flex min-h-11 items-center border border-charcoal/30 bg-white px-4 text-[11px] font-semibold tracking-[0.14em] text-black uppercase transition-colors duration-200 hover:border-black"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <aside className="h-fit border border-charcoal/20 bg-white p-4 sm:p-5">
            <h2 className="text-lg font-semibold text-black">Summary</h2>
            <p className="mt-3 flex justify-between text-sm text-charcoal">
              <span>Subtotal</span>
              <span className="font-medium text-black">
                {formatPKR(subtotal)}
              </span>
            </p>
            <p className="mt-2 text-xs text-medium-grey">
              Shipping is calculated at checkout from your city. Prices
              and stock were just re-checked with the server.
            </p>
            <Link href="/checkout" className={`${buttonClass} mt-5 w-full text-center`}>
              Proceed to checkout
            </Link>
            <Link
              href="/shop"
              className="mt-3 block text-center text-xs font-semibold tracking-[0.15em] text-charcoal uppercase transition-colors duration-200 hover:text-black"
            >
              Continue shopping
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
