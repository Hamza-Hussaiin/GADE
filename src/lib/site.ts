/**
 * Site constants for GADE.
 *
 * The phase type and the default phase live here; the live value is data,
 * served by the brand service (`src/server/services/brand.ts`) from the
 * `site_settings` table, with these constants as the no-database fallback.
 * `src/proxy.ts` uses the same default for the Phase 1 redirect rule.
 */
export type SitePhase = "coming_soon" | "live";

export const SITE = {
  name: "GADE",
  phase: "coming_soon",
} as const satisfies { name: string; phase: SitePhase };

export function isSitePhase(value: unknown): value is SitePhase {
  return value === "coming_soon" || value === "live";
}

/**
 * Resolve the transport phase for the proxy and the home page: ONLY an
 * explicit `gade_phase` cookie overrides the default. That cookie is
 * set per-browser by the Brand Settings admin (launch switch mirror)
 * or by the Coming Soon eye icon (`/?preview=live`, owner testing).
 *
 * The SITE_PHASE environment variable deliberately does NOT participate
 * any more (owner decision 2026-11-29): an env var set on a deployment
 * silently showed the store to every visitor, bypassing the Coming
 * Soon page. The real launch switch is the database `phase` setting in
 * Brand Settings; until it flips, the store is visible only through
 * the eye-icon preview cookie. Pure and synchronous so it can run
 * before a request is routed.
 */
export function resolvePhase(input: {
  cookiePhase?: string | undefined;
}): SitePhase {
  if (isSitePhase(input.cookiePhase)) return input.cookiePhase;
  return SITE.phase;
}
