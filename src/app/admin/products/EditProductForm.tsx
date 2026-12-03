"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  buttonClass,
  cardClass,
  inputClass,
  labelClass,
  secondaryButtonClass,
} from "@/components/forms";
import { formatPKR } from "@/lib/money";
import ProductColours from "./ProductColours";
import { suggestSku } from "./VariantRows";
import { saveProductAction } from "./actions";

export interface EditVariantData {
  id: string;
  sku: string;
  size: string | null;
  colour: string | null;
  pricePaisa: number;
  stock: number;
  isActive: boolean;
}

interface NewRow {
  key: number;
  size: string;
  colour: string;
  sku: string;
  skuTouched: boolean;
}

function emptyRow(key: number): NewRow {
  return { key, size: "", colour: "", sku: "", skuTouched: false };
}

/**
 * The product edit page's ONE form (owner request, 2026-12-03): the
 * details, the colours and every variant row live in a single form
 * with a Save product button at the end, so an edit anywhere on the
 * page is applied by that one save. Before this, each section had
 * its own small form and button, and the owner reasonably edited
 * fields, scrolled to the end, found no Save there and lost the
 * changes. (Pictures, the size chart and the video keep their own
 * upload buttons — file uploads apply straight away.)
 */
export default function EditProductForm({
  productId,
  initialColours,
  variants,
  children,
}: {
  productId: string;
  initialColours: string[];
  variants: EditVariantData[];
  children: ReactNode;
}) {
  const [colours, setColours] = useState<string[]>(initialColours);
  const [newRows, setNewRows] = useState<NewRow[]>([]);
  const [nextKey, setNextKey] = useState(0);
  // Variants marked for removal: nothing is deleted until Save
  // product is pressed, and Undo is one click until then.
  const [removedIds, setRemovedIds] = useState<ReadonlySet<string>>(
    new Set(),
  );

  function setRemoved(variantId: string, removed: boolean) {
    setRemovedIds((current) => {
      const next = new Set(current);
      if (removed) {
        next.add(variantId);
      } else {
        next.delete(variantId);
      }
      return next;
    });
  }

  // Colour choices for a variant row: the live colours list first,
  // plus the row's own current colour when it is not on the list, so
  // an existing value is always selectable.
  function colourOptionsFor(current: string | null): string[] {
    const options = [...colours];
    if (current && !options.includes(current)) {
      options.push(current);
    }
    return options;
  }

  function updateNewRow(key: number, patch: Partial<NewRow>) {
    setNewRows((current) =>
      current.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, ...patch };
        if (
          (patch.size !== undefined || patch.colour !== undefined) &&
          !next.skuTouched
        ) {
          next.sku = suggestSku(next.size, next.colour);
        }
        if (patch.sku !== undefined) {
          next.skuTouched = true;
        }
        return next;
      }),
    );
  }

  return (
    <form
      id="edit-product-form"
      action={saveProductAction}
      className="mt-8 flex flex-col gap-8"
    >
      <input type="hidden" name="id" value={productId} />

      <section className={cardClass} aria-label="Product details">
        <h2 className="text-lg font-semibold text-black">Details</h2>
        <div className="mt-4">{children}</div>
        <div className="mt-6 border-t border-charcoal/15 pt-5">
          <ProductColours initial={initialColours} onChange={setColours} />
          <p className="mt-2 text-xs text-medium-grey">
            These are the colours the shop shows for this product.
            Pictures and variants pick their colour from this list.
          </p>
        </div>
      </section>

      <section className={cardClass} aria-label="Variants">
        <h2 className="text-lg font-semibold text-black">Variants</h2>
        <p className="mt-1 text-sm text-medium-grey">
          Edit any row here, add new variants with the button below,
          then press Save product at the end of the page. One save
          applies every change on this page, stock included. The Stock
          box takes the exact number on hand. Remove variant takes a
          variant out completely when you save: it disappears from the
          shop, the inventory and every customer&apos;s cart, while
          past orders keep their records. Deliveries and
          corrections can also be recorded as adjustments on the{" "}
          <Link
            href="/admin/inventory"
            className="font-semibold text-black transition-opacity duration-200 hover:opacity-70"
          >
            Inventory page
          </Link>
          .
        </p>

        <input
          type="hidden"
          name="existingVariantCount"
          value={variants.length}
        />
        <div className="mt-4 flex flex-col gap-4">
          {variants.map((variant, i) =>
            removedIds.has(variant.id) ? (
              <div
                key={variant.id}
                className="border border-charcoal/20 bg-light-grey p-4"
              >
                <input
                  type="hidden"
                  name={`ev.${i}.id`}
                  value={variant.id}
                />
                <input
                  type="hidden"
                  name={`ev.${i}.removed`}
                  value="on"
                />
                <p className="text-sm text-charcoal">
                  <strong className="text-black">{variant.sku}</strong>{" "}
                  will be removed when you press Save product. It will
                  disappear from the shop, the inventory and every
                  cart. Past orders keep their records.
                </p>
                <button
                  type="button"
                  onClick={() => setRemoved(variant.id, false)}
                  className={`${secondaryButtonClass} mt-3`}
                >
                  Undo
                </button>
              </div>
            ) : (
              <div
                key={variant.id}
                className="grid gap-3 border border-charcoal/20 p-4 sm:grid-cols-6"
              >
              <input
                type="hidden"
                name={`ev.${i}.id`}
                value={variant.id}
              />
              <div className="sm:col-span-2">
                <label
                  htmlFor={`ev-sku-${variant.id}`}
                  className={labelClass}
                >
                  SKU
                </label>
                <input
                  id={`ev-sku-${variant.id}`}
                  name={`ev.${i}.sku`}
                  defaultValue={variant.sku}
                  className={inputClass}
                />
              </div>
              <div>
                <label
                  htmlFor={`ev-size-${variant.id}`}
                  className={labelClass}
                >
                  Size
                </label>
                <input
                  id={`ev-size-${variant.id}`}
                  name={`ev.${i}.size`}
                  defaultValue={variant.size ?? ""}
                  className={inputClass}
                />
              </div>
              <div>
                <label
                  htmlFor={`ev-colour-${variant.id}`}
                  className={labelClass}
                >
                  Colour
                </label>
                <select
                  id={`ev-colour-${variant.id}`}
                  name={`ev.${i}.colour`}
                  defaultValue={variant.colour ?? ""}
                  className={inputClass}
                >
                  <option value="">No colour</option>
                  {colourOptionsFor(variant.colour).map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor={`ev-price-${variant.id}`}
                  className={labelClass}
                >
                  Price (PKR)
                </label>
                <input
                  id={`ev-price-${variant.id}`}
                  name={`ev.${i}.price`}
                  inputMode="decimal"
                  defaultValue={(variant.pricePaisa / 100).toString()}
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-medium-grey">
                  {formatPKR(variant.pricePaisa)}
                </p>
              </div>
              <div>
                <label
                  htmlFor={`ev-stock-${variant.id}`}
                  className={labelClass}
                >
                  Stock
                </label>
                <input
                  id={`ev-stock-${variant.id}`}
                  name={`ev.${i}.stock`}
                  type="number"
                  min={0}
                  defaultValue={variant.stock}
                  className={inputClass}
                />
              </div>
              <div className="flex flex-wrap items-center gap-4 sm:col-span-6">
                <label className="flex items-center gap-2 text-sm text-charcoal">
                  <input
                    type="checkbox"
                    name={`ev.${i}.active`}
                    defaultChecked={variant.isActive}
                  />
                  Variant active
                </label>
                <button
                  type="button"
                  onClick={() => setRemoved(variant.id, true)}
                  className={secondaryButtonClass}
                >
                  Remove variant
                </button>
              </div>
              </div>
            ),
          )}
        </div>

        <input type="hidden" name="newVariantCount" value={newRows.length} />
        {newRows.length > 0 ? (
          <div className="mt-6 flex flex-col gap-4">
            {newRows.map((row, i) => (
              <div
                key={row.key}
                className="grid gap-3 border border-charcoal/20 p-4 sm:grid-cols-6"
              >
                <div className="sm:col-span-2">
                  <label
                    htmlFor={`nv-sku-${row.key}`}
                    className={labelClass}
                  >
                    SKU (blank = made from colour and size)
                  </label>
                  <input
                    id={`nv-sku-${row.key}`}
                    name={`nv.${i}.sku`}
                    value={row.sku}
                    onChange={(event) =>
                      updateNewRow(row.key, { sku: event.target.value })
                    }
                    placeholder="BLACK-M"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor={`nv-size-${row.key}`}
                    className={labelClass}
                  >
                    Size
                  </label>
                  <input
                    id={`nv-size-${row.key}`}
                    name={`nv.${i}.size`}
                    value={row.size}
                    onChange={(event) =>
                      updateNewRow(row.key, { size: event.target.value })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor={`nv-colour-${row.key}`}
                    className={labelClass}
                  >
                    Colour
                  </label>
                  <select
                    id={`nv-colour-${row.key}`}
                    name={`nv.${i}.colour`}
                    value={row.colour}
                    onChange={(event) =>
                      updateNewRow(row.key, { colour: event.target.value })
                    }
                    className={inputClass}
                  >
                    <option value="">No colour</option>
                    {colours.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor={`nv-price-${row.key}`}
                    className={labelClass}
                  >
                    Price (PKR)
                  </label>
                  <input
                    id={`nv-price-${row.key}`}
                    name={`nv.${i}.price`}
                    inputMode="decimal"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor={`nv-stock-${row.key}`}
                    className={labelClass}
                  >
                    Initial stock
                  </label>
                  <input
                    id={`nv-stock-${row.key}`}
                    name={`nv.${i}.stock`}
                    type="number"
                    min={0}
                    defaultValue={0}
                    className={inputClass}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-4 sm:col-span-6">
                  <label className="flex items-center gap-2 text-sm text-charcoal">
                    <input
                      type="checkbox"
                      name={`nv.${i}.active`}
                      defaultChecked
                    />
                    Variant active
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setNewRows((current) =>
                        current.filter((r) => r.key !== row.key),
                      )
                    }
                    className={secondaryButtonClass}
                  >
                    Remove row
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <div className="mt-6">
          <button
            type="button"
            onClick={() => {
              setNewRows((current) => [...current, emptyRow(nextKey)]);
              setNextKey((key) => key + 1);
            }}
            className={secondaryButtonClass}
          >
            Add variant
          </button>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className={buttonClass}>
          Save product
        </button>
        <p className="text-sm text-medium-grey">
          Saves the details, colours and variants above, all together.
        </p>
      </div>
    </form>
  );
}
