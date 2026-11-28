/**
 * Shared form styling for the auth and admin pages (M1).
 *
 * Monochrome only — every class resolves to the five locked tokens in
 * src/styles/tokens.css (black, charcoal, white, light grey, medium
 * grey). Kept as constants so every form looks identical.
 */

export const inputClass =
  "w-full border border-charcoal/30 bg-white px-3 py-2 text-sm text-charcoal placeholder:text-medium-grey";

export const labelClass = "block text-sm font-medium text-charcoal";

export const buttonClass =
  "inline-block bg-black px-5 py-2.5 text-sm font-medium text-white transition-opacity duration-200 hover:opacity-80 disabled:opacity-50";

export const secondaryButtonClass =
  "inline-block border border-charcoal/40 bg-white px-4 py-2 text-sm text-charcoal transition-opacity duration-200 hover:opacity-70 disabled:opacity-50";

export const formErrorClass =
  "border border-charcoal bg-white px-4 py-3 text-sm text-charcoal";

export const noticeClass =
  "border border-charcoal/30 bg-white px-4 py-3 text-sm text-charcoal";

export const cardClass = "border border-charcoal/20 bg-white p-6 sm:p-8";

export const headingClass =
  "text-2xl font-bold tracking-tight text-black sm:text-3xl";
