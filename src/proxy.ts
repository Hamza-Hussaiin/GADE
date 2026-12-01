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
 * When `site.phase` is `live` (the value reaches the proxy through the
 * `gade_phase` cookie, which the Brand Settings admin mirrors on save
 * and the owner preview URL sets for owner testing), normal routing
 * applies.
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
    "font-src 'self' data:",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function proxy(request: NextRequest) {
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

  const phase = resolvePhase({
    cookiePhase: request.cookies.get("gade_phase")?.value,
  });
  if (phase === "live") {
    return next();
  }

  const { pathname } = request.nextUrl;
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
  if (/\.(png|jpe?g|webp|svg|ico|css|js|mjs|txt|xml|json|woff2?|map)$/i.test(pathname)) {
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
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
