import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { resolvePhase } from "./lib/site";
import { SESSION_COOKIE_NAME } from "./lib/session-cookie";

/**
 * Phase switch (P1.3 basics, FR-P1-8, ARCHITECTURE.md section 6).
 *
 * Next.js 16 renamed the middleware convention to Proxy: this file is
 * `src/proxy.ts` and exports `proxy`.
 *
 * While the phase is `coming_soon`, public routes redirect to `/`,
 * except the pages that must stay reachable: the Coming Soon page
 * itself, brand assets, API routes, and the account/admin entry points
 * (`/login`, `/signup`, `/change-password`, `/verify-email/…`,
 * `/forgot-password`, `/reset-password/…`,
 * `/account`, `/admin/…`) — staff and Super Admin can sign in and work
 * during Phase 1, and customers can create accounts.
 *
 * A request carrying a session cookie is also let through (staff
 * preview of the storefront). The proxy can only check the cookie's
 * presence — it runs at the edge without database access; the real
 * session validation (hash, expiry, user status) happens server-side
 * on every request (src/server/auth/session.ts), and protected pages
 * enforce their own guards regardless of this preview pass.
 *
 * When `site.phase` is `live`, normal routing applies. The proxy
 * cannot read the database, so it asks the app's own /api/site-phase
 * route for the database phase and caches the answer for a few
 * seconds (see databasePhase below). The `gade_phase` cookie remains
 * as the per-browser PREVIEW override: while the database says
 * coming_soon, a browser carrying the cookie (the Brand Settings
 * mirror, or the `?preview=live` URL) still sees the store. Either
 * source saying `live` opens the gate; both must say coming_soon
 * for the gate to hold. (The cookie alone used to decide, which
 * meant that after the owner flipped the store live, every visitor
 * except the owner's own browser was still gated and could never
 * open the shop or order — found by the ordering-flow verification
 * on 2026-12-03.)
 *
 * The proxy also owns the Content-Security-Policy (audit MIN-28,
 * enforced 2026-11-30): every response gets a per-request nonce, and
 * scripts are admitted only with that nonce ('strict-dynamic' then
 * extends trust to the scripts those load). The policy ships enforced,
 * not report-only — it was verified page by page with a real browser
 * (Playwright console capture on home, shop, product, login and admin
 * routes) before the switch.
 */

const ALLOWED_PREFIXES = [
  "/brand",
  "/api",
  "/admin",
  "/login",
  "/signup",
  "/change-password",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
  "/account",
  "/checkout",
] as const;

function contentSecurityPolicy(nonce: string): string {
  // React's development build uses eval() to reconstruct component
  // stacks, and Turbopack's dev runtime needs it too — so 'unsafe-eval'
  // is added ONLY under `next dev`. Production never sees it: React
  // does not use eval in production builds.
  const devEval =
    process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${devEval}`,
    // Tailwind and Next emit inline <style> and style attributes;
    // styles cannot smuggle script, so 'unsafe-inline' stays for them.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://res.cloudinary.com",
    "media-src 'self' https://res.cloudinary.com",
    "font-src 'self' data:",
    "connect-src 'self' https://api.cloudinary.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/**
 * The database phase, via the app's own /api/site-phase route,
 * cached per proxy instance for a few seconds so the lookup costs
 * one small request per instance per window, not one per page view.
 * Returns null when the route cannot be reached or answers nonsense;
 * the caller then falls back to the cookie alone, which fails
 * CLOSED for the public (coming_soon) — a lookup hiccup must never
 * open the store early, and the cache makes hiccups rare and brief
 * after launch.
 */
let phaseCache: { phase: "live" | "coming_soon"; at: number } | null =
  null;
const PHASE_CACHE_MS = 30_000;

async function databasePhase(
  request: NextRequest,
): Promise<"live" | "coming_soon" | null> {
  const now = Date.now();
  if (phaseCache && now - phaseCache.at < PHASE_CACHE_MS) {
    return phaseCache.phase;
  }
  try {
    const response = await fetch(
      new URL("/api/site-phase", request.nextUrl.origin),
      { cache: "no-store" },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as { phase?: unknown };
    if (data.phase === "live" || data.phase === "coming_soon") {
      phaseCache = { phase: data.phase, at: now };
      return data.phase;
    }
  } catch {
    // Fall through to the cookie-only decision.
  }
  return null;
}

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = contentSecurityPolicy(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const next = () => {
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    response.headers.set("Content-Security-Policy", csp);
    return response;
  };
  const redirect = (url: URL) => {
    const response = NextResponse.redirect(url);
    response.headers.set("Content-Security-Policy", csp);
    return response;
  };

  // Owner testing shortcut (polish pass, 2026-11-29; the visible eye
  // icon was removed on 2026-12-01, the URL stays): visiting
  // `/?preview=live` pins the
  // existing `gade_phase` preview cookie for a day and redirects to the
  // clean URL — the storefront then renders exactly as visitors will
  // see it at launch. `?preview=off` clears the cookie again. This does
  // NOT change the real phase setting in Brand Settings; it only
  // affects the browser that clicked it.
  const preview = request.nextUrl.searchParams.get("preview");
  if (preview === "live" || preview === "off") {
    const url = request.nextUrl.clone();
    url.searchParams.delete("preview");
    const response = redirect(url);
    if (preview === "live") {
      response.cookies.set("gade_phase", "live", {
        path: "/",
        maxAge: 60 * 60 * 24,
        sameSite: "lax",
      });
    } else {
      response.cookies.delete("gade_phase");
    }
    return response;
  }

  const { pathname } = request.nextUrl;
  // The phase route itself must never be gated or re-looked-up: it
  // is how the gate learns the phase (and /api is public below too).
  if (pathname === "/api/site-phase") {
    return next();
  }

  const cookiePhase = resolvePhase({
    cookiePhase: request.cookies.get("gade_phase")?.value,
  });
  const dbPhase = await databasePhase(request);
  const phase =
    dbPhase === "live" || cookiePhase === "live" ? "live" : "coming_soon";
  if (phase === "live") {
    return next();
  }
  if (pathname === "/") {
    return next();
  }
  if (ALLOWED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return next();
  }
  // Static files and metadata routes carry a file extension. Audit
  // MIN-05: the bypass used to accept ANY dotted path (e.g. /a.b),
  // which quietly punched through the Coming Soon gate; only known
  // asset extensions pass now.
  if (/\.(png|jpe?g|webp|svg|ico|css|js|mjs|txt|xml|json|webmanifest|woff2?|map)$/i.test(pathname)) {
    return next();
  }
  // Signed-in staff / Super Admin preview (presence check only — see
  // the module comment; server-side validation is authoritative).
  if (request.cookies.has(SESSION_COOKIE_NAME)) {
    return next();
  }

  const url = request.nextUrl.clone();
  url.pathname = "/";
  return redirect(url);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sitemap.xml|robots.txt).*)",
  ],
};
