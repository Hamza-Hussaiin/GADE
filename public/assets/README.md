# Brand assets — received 2026-11-28

Two assets were received from the owner on 2026-11-28:

| Asset | Dimensions | Local file (this slice) | Notes |
| --- | --- | --- | --- |
| GADE logo | 1600 x 665 JPEG | `public/brand/gade-logo.jpg` | Cream "GADÉ" lettering on a black background, diamond-G mark above. Served through `<BrandLogo />` via the brand service's `logoSrc`. |
| Coming Soon design reference | 1600 x 900 JPEG | `public/brand/coming-soon-reference.jpg` | The design the Phase 1 page matches; kept as the reference for P1.2 and as the social-preview source. |

Status of the two conflicts recorded in TRACK.md:

1. **Supporting line — RESOLVED by the owner (2026-11-28).** The page uses
   the design's line, "A new perspective on everyday fashion." See the
   decision notes in TRACK.md.
2. **Logo format — still open.** The supplied logo is a non-transparent
   JPEG; FR-BRAND-1 prefers SVG, or PNG/WebP with transparency. The
   supplied file is used as-is in this slice; a transparent/SVG version
   remains on the client input list.

Note for whoever pushes this slice: the two JPEGs are binary files. The
per-file GitHub API used for the S0.1 push cannot carry binaries, so these
two files need a normal `git push` (or a follow-up) to reach the repo.
