# Brand assets — received 2026-11-28

Two assets were received from the owner on 2026-11-28:

| Asset | Dimensions | Local file (this slice) | Notes |
| --- | --- | --- | --- |
| GADE logo | 1600 x 665 JPEG | `public/brand/gade-logo.jpg` | Cream "GADÉ" lettering on a black background, diamond-G mark above. Legacy file: kept so older stored `logo_src` values still resolve; no longer rendered (see the transparent cuttings below). |
| GADE logo, wordmark, dark | 1202 x 274 PNG, transparent | `public/brand/gade-logo-wordmark-black.png` | Near-black "GADÉ" wordmark re-cut from the original on 2026-11-29. The built-in default `logoSrc`; rendered by `<BrandLogo />` on light surfaces. |
| GADE logo, wordmark, light | 1202 x 274 PNG, transparent | `public/brand/gade-logo-wordmark-cream.png` | Cream (#EFE9DB) wordmark; rendered by `<BrandLogo tone="light" />` on dark/black surfaces. |
| GADE logo, full, dark / light | 1202 x 547 PNG, transparent | `public/brand/gade-logo-full-black.png`, `public/brand/gade-logo-full-cream.png` | Diamond-G mark above the wordmark, both tones. Held for future use; the site renders the wordmark. |
| GADE logo, mark only, dark / light | 324 x 291 PNG, transparent | `public/brand/gade-logo-mark-black.png`, `public/brand/gade-logo-mark-cream.png` | Diamond-G mark alone, both tones. Held for future use (favicon/app icon candidates). |
| Coming Soon design reference | 1600 x 900 JPEG | `public/brand/coming-soon-reference.jpg` | The design the Phase 1 page matches; kept as the reference for P1.2 and as the social-preview source. |

Status of the two conflicts recorded in TRACK.md:

1. **Supporting line — RESOLVED by the owner (2026-11-28).** The page uses
   the design's line, "A new perspective on everyday fashion." See the
   decision notes in TRACK.md.
2. **Logo format — RESOLVED (2026-11-29).** The supplied logo was a
   non-transparent JPEG; on the light storefront header it rendered as
   a black rectangular box. The artwork was re-cut as transparent PNGs
   (wordmark in near-black and cream, plus full and mark-only variants —
   see the table above), satisfying FR-BRAND-1's PNG-with-transparency
   option. `<BrandLogo />` picks the cutting by its `tone` prop via
   `resolveLogoSrc` in `src/lib/logo.ts`; admin-uploaded logos render
   as-is. An SVG redraw remains a possible future refinement.

Note for whoever pushes this slice: the JPEGs and PNGs are binary
files. The per-file GitHub API used for the S0.1 push cannot carry
binaries, so these files need a normal `git push` (or the owner placing
them locally, as with the transparent PNGs) to reach the repo.
