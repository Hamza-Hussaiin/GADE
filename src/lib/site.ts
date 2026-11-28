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
 * Resolve the active phase for the proxy (P1.3 basics): an explicit
 * `gade_phase` cookie wins (staff preview / future admin switch), then the
 * SITE_PHASE environment override, then the default. Pure and synchronous
 * so it can run before a request is routed.
 */
export function resolvePhase(input: {
  cookiePhase?: string | undefined;
  envPhase?: string | undefined;
}): SitePhase {
  if (isSitePhase(input.cookiePhase)) return input.cookiePhase;
  if (isSitePhase(input.envPhase)) return input.envPhase;
  return SITE.phase;
}
