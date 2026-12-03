"use client";

import { useState } from "react";
import {
  inputClass,
  labelClass,
  secondaryButtonClass,
} from "@/components/forms";

/**
 * Variant rows for the New Product form (rebuilt again 2026-12-03 on
 * the owner's report). The section now starts EMPTY: a product saves
 * perfectly well with no variants at all, and rows appear only when
 * the owner presses "Add variant" — one compact row per size and
 * colour combination. The colour is picked from the product's
 * Colours list (never retyped), and the SKU fills itself in from the
 * colour and size (BLACK-M) unless the owner types their own. Field
 * names keep the `v<index>.` shape the create action parses, and the
 * row count travels in a hidden field.
 */

interface VariantRow {
  key: number;
  sku: string;
  size: string;
  colour: string;
  price: string;
  stock: string;
  active: boolean;
  skuTouched: boolean;
}

const MAX_ROWS = 24;

function emptyRow(key: number): VariantRow {
  return {
    key,
    sku: "",
    size: "",
    colour: "",
    price: "",
    stock: "0",
    active: true,
    skuTouched: false,
  };
}

export function suggestSku(size: string, colour: string): string {
  return [colour, size]
    .map((part) => part.trim().toUpperCase().replace(/\s+/g, "-"))
    .filter(Boolean)
    .join("-");
}

export default function VariantRows({ colours }: { colours: string[] }) {
  const [rows, setRows] = useState<VariantRow[]>([]);
  const [nextKey, setNextKey] = useState(0);

  function update(key: number, patch: Partial<VariantRow>) {
    setRows((current) =>
      current.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, ...patch };
        if (
          (patch.size !== undefined || patch.colour !== undefined) &&
          !next.skuTouched
        ) {
          next.sku = suggestSku(next.size, next.colour);
        }
        return next;
      }),
    );
  }

  function addRow() {
    if (rows.length >= MAX_ROWS) return;
    setRows((current) => [...current, emptyRow(nextKey)]);
    setNextKey((key) => key + 1);
  }

  function removeRow(key: number) {
    setRows((current) => current.filter((row) => row.key !== key));
  }

  return (
    <div className="mt-4">
      <input type="hidden" name="variantCount" value={rows.length} />
      {rows.length === 0 ? (
        <p className="border border-dashed border-charcoal/25 px-4 py-5 text-sm text-medium-grey">
          No variants yet. That is fine: the product still saves and
          shows in the shop. Add a variant only when this product sells
          in a size or colour, for example Black in M.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((row, index) => (
            <div
              key={row.key}
              className="border border-charcoal/20 p-3"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium tracking-wide text-medium-grey uppercase">
                  Variant {index + 1}
                </p>
                <button
                  type="button"
                  onClick={() => removeRow(row.key)}
                  aria-label={`Remove variant ${index + 1}`}
                  className="flex h-6 w-6 items-center justify-center text-base leading-none text-charcoal transition-colors duration-200 hover:bg-black hover:text-white"
                >
                  ×
                </button>
              </div>
              <div className="mt-2 grid gap-3 sm:grid-cols-6">
                <div>
                  <label htmlFor={`v${index}-colour`} className={labelClass}>
                    Colour
                  </label>
                  <select
                    id={`v${index}-colour`}
                    name={`v${index}.colour`}
                    value={row.colour}
                    onChange={(event) =>
                      update(row.key, { colour: event.target.value })
                    }
                    className={inputClass}
                  >
                    <option value="">No colour</option>
                    {colours.map((colour) => (
                      <option key={colour} value={colour}>
                        {colour}
                      </option>
                    ))}
                    {row.colour && !colours.includes(row.colour) ? (
                      <option value={row.colour}>{row.colour}</option>
                    ) : null}
                  </select>
                </div>
                <div>
                  <label htmlFor={`v${index}-size`} className={labelClass}>
                    Size
                  </label>
                  <input
                    id={`v${index}-size`}
                    name={`v${index}.size`}
                    value={row.size}
                    onChange={(event) =>
                      update(row.key, { size: event.target.value })
                    }
                    className={inputClass}
                    placeholder="M"
                  />
                </div>
                <div>
                  <label htmlFor={`v${index}-price`} className={labelClass}>
                    Price (PKR)
                  </label>
                  <input
                    id={`v${index}-price`}
                    name={`v${index}.price`}
                    inputMode="decimal"
                    value={row.price}
                    onChange={(event) =>
                      update(row.key, { price: event.target.value })
                    }
                    className={inputClass}
                    placeholder="2,499"
                  />
                </div>
                <div>
                  <label htmlFor={`v${index}-stock`} className={labelClass}>
                    Stock
                  </label>
                  <input
                    id={`v${index}-stock`}
                    name={`v${index}.stock`}
                    type="number"
                    min={0}
                    value={row.stock}
                    onChange={(event) =>
                      update(row.key, { stock: event.target.value })
                    }
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor={`v${index}-sku`} className={labelClass}>
                    SKU
                  </label>
                  <input
                    id={`v${index}-sku`}
                    name={`v${index}.sku`}
                    value={row.sku}
                    onChange={(event) =>
                      update(row.key, {
                        sku: event.target.value,
                        skuTouched: true,
                      })
                    }
                    className={inputClass}
                    placeholder="BLACK-M"
                  />
                </div>
              </div>
              <label className="mt-3 flex items-center gap-2 text-sm text-charcoal">
                <input
                  type="checkbox"
                  name={`v${index}.active`}
                  checked={row.active}
                  onChange={(event) =>
                    update(row.key, { active: event.target.checked })
                  }
                />
                Variant active
              </label>
            </div>
          ))}
        </div>
      )}
      <div className="mt-4">
        <button
          type="button"
          onClick={addRow}
          disabled={rows.length >= MAX_ROWS}
          className={secondaryButtonClass}
        >
          Add variant
        </button>
        <p className="mt-2 text-xs text-medium-grey">
          One row per size and colour combination you actually sell.
          The SKU fills itself from the colour and size; type over it
          if you use your own codes.
        </p>
      </div>
    </div>
  );
}
