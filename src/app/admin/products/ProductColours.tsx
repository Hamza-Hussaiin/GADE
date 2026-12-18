"use client";

import { useState } from "react";
import { inputClass, labelClass, secondaryButtonClass,
  pageIntroClass,
} from "@/components/forms";

/**
 * The Colours editor for the product form (owner request,
 * 2026-12-03). The admin types a colour name once and presses Add;
 * the colour joins the product's list as a chip. The list is the one
 * source the rest of the form reads: each colour gets its own
 * picture group below, and variant rows pick their colour from it
 * instead of retyping the name (and mistyping it). The list travels
 * to the server as one hidden `colourName` input per colour.
 *
 * Controlled when `onChange` is given (the New Product form mirrors
 * the list into its picture groups and variant rows); on the edit
 * page it simply manages itself from `initial`.
 */
export default function ProductColours({
  initial,
  onChange,
}: {
  initial: string[];
  onChange?: (colours: string[]) => void;
}) {
  const [colours, setColours] = useState<string[]>(initial);
  const [draft, setDraft] = useState("");

  function apply(next: string[]) {
    setColours(next);
    onChange?.(next);
  }

  function addDraft() {
    const name = draft.trim();
    if (!name) return;
    if (colours.some((colour) => colour.toLowerCase() === name.toLowerCase())) {
      setDraft("");
      return;
    }
    apply([...colours, name]);
    setDraft("");
  }

  function remove(name: string) {
    apply(colours.filter((colour) => colour !== name));
  }

  return (
    <div>
      {colours.map((colour) => (
        <input key={colour} type="hidden" name="colourName" value={colour} />
      ))}
      <span className={labelClass}>Colours of this product</span>
      {colours.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-2" aria-label="Product colours">
          {colours.map((colour) => (
            <li
              key={colour}
              className="flex items-center gap-2 border border-charcoal/30 bg-light-grey py-1 pr-1 pl-3 text-sm text-black"
            >
              {colour}
              <button
                type="button"
                onClick={() => remove(colour)}
                aria-label={`Remove colour ${colour}`}
                className="flex h-6 w-6 items-center justify-center text-base leading-none text-charcoal transition-colors duration-200 hover:bg-black hover:text-white"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={pageIntroClass}>
          No colours yet. Add the colours this product comes in, for
          example Black and White. Each colour gets its own pictures
          below, and shoppers pick the colour on the product page.
        </p>
      )}
      <div className="mt-3 flex max-w-md gap-2">
        <input
          aria-label="New colour name"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addDraft();
            }
          }}
          className={inputClass}
          placeholder="Colour name, for example Black"
        />
        <button
          type="button"
          onClick={addDraft}
          className={`${secondaryButtonClass} shrink-0`}
        >
          Add colour
        </button>
      </div>
    </div>
  );
}
