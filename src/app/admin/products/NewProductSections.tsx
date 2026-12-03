"use client";

import { useState } from "react";
import { cardClass, inputClass, labelClass } from "@/components/forms";
import ProductColours from "./ProductColours";
import VariantRows from "./VariantRows";

/**
 * The colour-driven middle of the New Product form (owner request,
 * 2026-12-03). One client component holds the product's colour list
 * so the three sections stay in step:
 *
 * - Colours: the admin declares the colours the product comes in.
 * - Pictures: one picture group per colour (front, back, extra),
 *   saved already tagged with that colour, plus a shared group for
 *   pictures that suit every colour. No colour names are ever typed
 *   next to a picture again — the group IS the tag.
 * - Variants: starts empty and grows only via Add variant; each row
 *   picks its colour from the list above.
 */
export default function NewProductSections() {
  const [colours, setColours] = useState<string[]>([]);

  return (
    <>
      <section className={cardClass} aria-label="Colours">
        <h2 className="text-lg font-semibold text-black">Colours</h2>
        <p className="mt-1 text-sm text-medium-grey">
          The colours this product comes in. Everything else on this
          page follows from this list.
        </p>
        <div className="mt-4">
          <ProductColours initial={[]} onChange={setColours} />
        </div>
      </section>

      <section className={cardClass} aria-label="Pictures">
        <h2 className="text-lg font-semibold text-black">Pictures</h2>
        <p className="mt-2 text-sm text-medium-grey">
          Add the pictures of each colour in its own group. On the
          product page, picking a colour shows that colour&apos;s
          pictures: the first is the front, the second is the back.
          Pictures in the shared group suit every colour. All pictures
          are optional and can be changed later on the product page.
        </p>

        <div className="mt-5">
          <h3 className="text-sm font-semibold text-black">
            Shared pictures (every colour)
          </h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {[
              "Front picture",
              "Back picture",
              "Extra picture 3",
              "Extra picture 4",
              "Extra picture 5",
            ].map((label, slot) => (
              <div key={label}>
                <label htmlFor={`product-image-${slot}`} className={labelClass}>
                  {label}
                </label>
                <input
                  id={`product-image-${slot}`}
                  name={`image${slot}`}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className={inputClass}
                />
              </div>
            ))}
          </div>
        </div>

        {colours.map((colour, colourIndex) => (
          <div key={colour} className="mt-6 border-t border-charcoal/15 pt-5">
            <input
              type="hidden"
              name={`cimgColour.${colourIndex}`}
              value={colour}
            />
            <h3 className="text-sm font-semibold text-black">
              {colour} pictures
            </h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {["Front picture", "Back picture", "Extra picture"].map(
                (label, slot) => (
                  <div key={label}>
                    <label
                      htmlFor={`cimg-${colourIndex}-${slot}`}
                      className={labelClass}
                    >
                      {colour} · {label}
                    </label>
                    <input
                      id={`cimg-${colourIndex}-${slot}`}
                      name={`cimg.${colourIndex}.${slot}`}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className={inputClass}
                    />
                  </div>
                ),
              )}
            </div>
          </div>
        ))}

        <div className="mt-6 border-t border-charcoal/15 pt-5">
          <label htmlFor="product-size-chart" className={labelClass}>
            Size chart picture (optional)
          </label>
          <input
            id="product-size-chart"
            name="sizeChart"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className={inputClass}
          />
          <p className="mt-1 text-xs text-medium-grey">
            Shown on the product page so customers can check their
            size. A video can be added from the product page after
            creating it.
          </p>
        </div>
      </section>

      <section className={cardClass} aria-label="Variants">
        <h2 className="text-lg font-semibold text-black">Variants</h2>
        <p className="mt-1 text-sm text-medium-grey">
          Sizes and stock for the colours above. Price in rupees;
          initial stock is recorded as an opening stock movement. More
          variants can be added after saving.
        </p>
        <VariantRows colours={colours} />
      </section>
    </>
  );
}
