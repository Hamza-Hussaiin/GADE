"use client";

import { useState } from "react";
import {
  inputClass,
  labelClass,
  secondaryButtonClass,
} from "@/components/forms";

/**
 * Variant rows for the New Product form (rebuilt 2026-12-03 on the
 * owner's report). The old form had exactly five fixed rows, so a
 * normal range (say 3 colours × 4 sizes) could not be created in one
 * go, and every row demanded a hand-typed unique SKU — reusing one
 * crashed the save. Now rows are added and removed as needed, and
 * the SKU fills itself in from the colour and size (BLACK-M) unless
 * the owner types their own. Field names keep the `v<index>.` shape
 * the create action has always parsed, and the row count travels in
 * a hidden field.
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

function suggestSku(size: string, colour: string): string {
  return [colour, size]
    .map((part) => part.trim().toUpperCase().replace(/\s+/g, "-"))
    .filter(Boolean)
    .join("-");
}

export default function VariantRows() {
  const [rows, setRows] = useState<VariantRow[]>(() => [
    emptyRow(0),
    emptyRow(1),
    emptyRow(2),
  ]);
  const [nextKey, setNextKey] = useState(3);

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
    setRows((current) =>
      current.length <= 1 ? current : current.filter((row) => row.key !== key),
    );
  }

  return (
    <div className="mt-4 flex flex-col gap-4">
      <input type="hidden" name="variantCount" value={rows.length} />
      {rows.map((row, index) => (
        <fieldset
          key={row.key}
          className="grid gap-3 border border-charcoal/20 p-4 sm:grid-cols-6"
        >
          <legend className="px-1 text-xs font-medium tracking-wide text-medium-grey uppercase">
            Variant {index + 1}
          </legend>
          <div className="sm:col-span-2">
            <label htmlFor={`v${index}-sku`} className={labelClass}>
              SKU
            </label>
            <input
              id={`v${index}-sku`}
              name={`v${index}.sku`}
              value={row.sku}
              onChange={(event) =>
                update(row.key, { sku: event.target.value, skuTouched: true })
              }
              className={inputClass}
              placeholder="BLACK-M"
            />
          </div>
          <div>
            <label htmlFor={`v${index}-size`} className={labelClass}>
              Size
            </label>
            <input
              id={`v${index}-size`}
              name={`v${index}.size`}
              value={row.size}
              onChange={(event) => update(row.key, { size: event.target.value })}
              className={inputClass}
              placeholder="M"
            />
          </div>
          <div>
            <label htmlFor={`v${index}-colour`} className={labelClass}>
              Colour
            </label>
            <input
              id={`v${index}-colour`}
              name={`v${index}.colour`}
              value={row.colour}
              onChange={(event) =>
                update(row.key, { colour: event.target.value })
              }
              className={inputClass}
              placeholder="Black"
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
              onChange={(event) => update(row.key, { price: event.target.value })}
              className={inputClass}
              placeholder="2,499"
            />
          </div>
          <div>
            <label htmlFor={`v${index}-stock`} className={labelClass}>
              Initial stock
            </label>
            <input
              id={`v${index}-stock`}
              name={`v${index}.stock`}
              type="number"
              min={0}
              value={row.stock}
              onChange={(event) => update(row.key, { stock: event.target.value })}
              className={inputClass}
            />
          </div>
          <div className="flex flex-wrap items-center gap-4 sm:col-span-6">
            <label className="flex items-center gap-2 text-sm text-charcoal">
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
            {rows.length > 1 ? (
              <button
                type="button"
                onClick={() => removeRow(row.key)}
                className="text-sm font-medium text-charcoal underline-offset-2 transition-colors duration-200 hover:text-black"
              >
                Remove this variant
              </button>
            ) : null}
          </div>
        </fieldset>
      ))}
      <div>
        <button
          type="button"
          onClick={addRow}
          disabled={rows.length >= MAX_ROWS}
          className={secondaryButtonClass}
        >
          Add another variant
        </button>
        <p className="mt-2 text-xs text-medium-grey">
          One row per size and colour combination. The SKU fills itself
          from the colour and size; type over it if you use your own
          codes. Empty rows are ignored.
        </p>
      </div>
    </div>
  );
}
