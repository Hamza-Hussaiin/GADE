/**
 * Built-in GADE logo assets (pure helpers, safe to import anywhere).
 *
 * The owner's original logo was a cream wordmark baked onto a solid
 * black JPEG (`/brand/gade-logo.jpg`, 1600x665). Rendered on the light
 * storefront header it showed as a black rectangular box, so on
 * 2026-11-29 the artwork was re-cut as transparent PNG wordmarks
 * (1202x274, mark removed, edges cleaned):
 *
 * - {@link LOGO_SRC_DARK}  — near-black wordmark, for light surfaces.
 * - {@link LOGO_SRC_LIGHT} — cream wordmark, for dark surfaces.
 *
 * Full (mark above wordmark, 1202x547) and mark-only (324x291) variants
 * exist in the same two tones as `gade-logo-full-*.png` and
 * `gade-logo-mark-*.png` under `public/brand/` for future use; the site
 * renders the wordmark.
 *
 * The PNG files are binaries: they cannot travel through the per-file
 * GitHub API, so the owner places them in `public/brand/` locally.
 */

/** Transparent wordmark for light backgrounds (the built-in default). */
export const LOGO_SRC_DARK = "/brand/gade-logo-wordmark-black.png";

/** Transparent wordmark for dark/black backgrounds. */
export const LOGO_SRC_LIGHT = "/brand/gade-logo-wordmark-cream.png";

/** The original black-box JPEG, kept so stored settings still resolve. */
export const LEGACY_LOGO_SRC = "/brand/gade-logo.jpg";

/**
 * Which built-in artwork a surface needs: `"dark"` artwork (near-black
 * lettering) sits on light backgrounds; `"light"` artwork (cream
 * lettering) sits on dark/black backgrounds.
 */
export type LogoTone = "dark" | "light";

const BUILT_IN_LOGOS: ReadonlySet<string> = new Set([
  LOGO_SRC_DARK,
  LOGO_SRC_LIGHT,
  LEGACY_LOGO_SRC,
]);

/** True when `logoSrc` is one of the built-in assets (not an upload). */
export function isBuiltInLogo(logoSrc: string): boolean {
  return BUILT_IN_LOGOS.has(logoSrc);
}

/**
 * Resolve the asset a <BrandLogo /> should render for a surface tone.
 *
 * Built-in assets (the current default, the light variant, and the
 * legacy JPEG a database may still hold in `logo_src`) map to the
 * transparent wordmark matching the tone. An admin-uploaded custom
 * logo (`/brand/logo-vN.*`) is returned unchanged for every tone —
 * a user upload cannot be recoloured.
 */
export function resolveLogoSrc(logoSrc: string, tone: LogoTone = "dark"): string {
  if (!isBuiltInLogo(logoSrc)) {
    return logoSrc;
  }
  return tone === "light" ? LOGO_SRC_LIGHT : LOGO_SRC_DARK;
}
