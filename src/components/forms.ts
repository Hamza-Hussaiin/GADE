/**
 * Shared form + UI styling (M1, refined in the 2026-11-29 design pass).
 *
 * Monochrome only — every class resolves to the five locked tokens in
 * src/styles/tokens.css (black, charcoal, white, light grey, medium
 * grey). The design language is editorial minimal: uppercase
 * letter-spaced micro-labels, hairline borders, sharp corners, generous
 * padding, and quick 200 ms transitions. Kept as constants so every
 * page looks identical.
 */

export const inputClass =
  "w-full border border-charcoal/25 bg-white px-3.5 py-2.5 text-base text-charcoal placeholder:text-medium-grey transition-colors duration-200 focus:border-black sm:text-sm";

export const labelClass =
  "block text-[11px] font-semibold tracking-[0.14em] text-charcoal uppercase";

export const buttonClass =
  "inline-block min-h-11 bg-black px-7 py-3 text-xs font-semibold tracking-[0.18em] text-white uppercase transition-opacity duration-200 hover:opacity-80 disabled:opacity-50";

export const secondaryButtonClass =
  "inline-block min-h-11 border border-black bg-white px-6 py-3 text-xs font-semibold tracking-[0.18em] text-black uppercase transition-colors duration-200 hover:bg-black hover:text-white disabled:opacity-50";

export const formErrorClass =
  "border border-black bg-white px-4 py-3 text-sm text-charcoal";

export const noticeClass =
  "border border-charcoal/25 bg-white px-4 py-3 text-sm text-charcoal";

export const cardClass = "border border-charcoal/15 bg-white p-5 sm:p-10";

export const headingClass =
  "text-3xl font-extrabold tracking-tight text-black sm:text-4xl";

/** Small uppercase label that sits above page/section titles. */
export const eyebrowClass =
  "text-[11px] font-semibold tracking-[0.3em] text-medium-grey uppercase";
