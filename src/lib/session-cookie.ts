/**
 * Session cookie name (M1, FR-AUTH-3).
 *
 * Lives in `src/lib` (no server-only imports) so the edge proxy
 * (`src/proxy.ts`) can check for the cookie's presence without importing
 * the session service. The proxy only checks presence — real validation
 * (hash lookup, expiry, user status) happens server-side on every
 * request in `src/server/auth/session.ts`.
 */
export const SESSION_COOKIE_NAME = "gade_session";
