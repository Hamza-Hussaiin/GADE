/**
 * Minimal site constants for the GADE scaffold (slice S0.1).
 * Brand data will be served from the database by the brand service
 * in slice P1.1 — this file carries no business logic.
 */
export type SitePhase = "coming_soon" | "live";

export const SITE = {
  name: "GADE",
  phase: "coming_soon",
} as const satisfies { name: string; phase: SitePhase };
