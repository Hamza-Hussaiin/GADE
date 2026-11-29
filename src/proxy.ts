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
 * and the Coming Soon eye icon sets for owner testing), normal routing
 * applies.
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

export function proxy(request: NextRequest) {
  // Owner testing shortcut (polish pass, 2026-11-29): the small eye icon
  // on the Coming Soon page links to `/?preview=live`, which pins the
  // existing `gade_phase` preview cookie for a day and redirects to the
  // clean URL — the storefront then renders exactly as visitors will
  // see it at launch. `?preview=off` clears the cookie again. This does
  // NOT change the real phase setting in Brand Settings; it only
  // affects the browser that clicked it.
  const preview = request.nextUrl.searchParams.get("preview");
  if (preview === "live" || preview === "off") {
    const url = request.nextUrl.clone();
    url.searchParams.delete("preview");
    const response = NextResponse.redirect(url);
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
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  if (pathname === "/") {
    return NextResponse.next();
  }
  if (ALLOWED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }
  // Static files and metadata routes carry a file extension. Audit
  // MIN-05: the bypass used to accept ANY dotted path (e.g. /a.b),
  // which quietly punched through the Coming Soon gate; only known
  // asset extensions pass now.
  if (/\.(png|jpe?g|webp|svg|ico|css|js|mjs|txt|xml|json|woff2?|map)$/i.test(pathname)) {
    return NextResponse.next();
  }
  // Signed-in staff / Super Admin preview (presence check only — see
  // the module comment; server-side validation is authoritative).
  if (request.cookies.has(SESSION_COOKIE_NAME)) {
    return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.pathname = "/";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
