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

/* Admin polish shared classes (2026-12-19). One table, badge and
   section language for every admin page so spacing, headers and
   status chips stop drifting page to page. */

/** Compact primary button for table row actions. */
export const smallButtonClass =
  "inline-block min-h-11 bg-black px-4 py-2.5 text-[11px] font-semibold tracking-[0.14em] whitespace-nowrap text-white uppercase transition-opacity duration-200 hover:opacity-80 disabled:opacity-50";

/** Compact secondary button for table row actions. */
export const smallSecondaryButtonClass =
  "inline-block min-h-11 border border-black bg-white px-4 py-2.5 text-[11px] font-semibold tracking-[0.14em] whitespace-nowrap text-black uppercase transition-colors duration-200 hover:bg-black hover:text-white disabled:opacity-50";

/** Muted paragraph under an admin page heading. */
export const pageIntroClass = "mt-2 max-w-3xl text-sm leading-relaxed text-medium-grey";

/** Section heading inside an admin page or card. */
export const sectionTitleClass =
  "text-base font-bold tracking-tight text-black sm:text-lg";

/** Scrollable table shell: hairline border, thin scrollbar, no page overflow. */
export const tableWrapClass =
  "scrollbar-thin overflow-x-auto border border-charcoal/15 bg-white";

export const tableClass = "w-full text-left text-sm";

export const tableHeadRowClass =
  "border-b border-charcoal/15 bg-light-grey/60 text-[11px] tracking-[0.14em] text-charcoal uppercase";

export const thClass = "px-4 py-3 font-semibold whitespace-nowrap";

export const tdClass = "px-4 py-3.5 align-top";

export const tableRowClass =
  "border-b border-charcoal/10 transition-colors duration-200 last:border-b-0 hover:bg-light-grey/50";

/** Status badges: solid for active states, outline for neutral,
    muted fill for inactive or waiting states. */
export const badgeSolidClass =
  "inline-block bg-black px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-white uppercase whitespace-nowrap";

export const badgeOutlineClass =
  "inline-block border border-charcoal/40 px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-charcoal uppercase whitespace-nowrap";

export const badgeMutedClass =
  "inline-block bg-light-grey px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-medium-grey uppercase whitespace-nowrap";

/** Consistent empty state panel. */
export const emptyStateClass =
  "border border-dashed border-charcoal/25 bg-white px-5 py-10 text-center text-sm text-medium-grey";
