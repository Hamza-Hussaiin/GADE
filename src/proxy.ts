import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { resolvePhase } from "./lib/site";

/**
 * Phase switch (P1.3 basics, FR-P1-8, ARCHITECTURE.md section 6).
 *
 * Next.js 16 renamed the middleware convention to Proxy: this file is
 * `src/proxy.ts` and exports `proxy`.
 *
 * While the phase is `coming_soon`, every public route other than `/`
 * redirects to `/`. Brand assets (`/brand/…`), API routes, and the staff
 * entry points (`/admin`, `/login`) stay reachable, as do static files
 * (excluded by the matcher and by the extension check below). When the
 * Super Admin flips `site.phase` to `live` (P1.3 admin; the value reaches
 * the proxy through the SITE_PHASE override or the `gade_phase` cookie
 * until then), normal routing applies.
 */

const ALLOWED_PREFIXES = ["/brand", "/api", "/admin", "/login"] as const;

export function proxy(request: NextRequest) {
  const phase = resolvePhase({
    cookiePhase: request.cookies.get("gade_phase")?.value,
    envPhase: process.env.SITE_PHASE,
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
  // Static files and metadata routes carry a file extension.
  if (pathname.includes(".")) {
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
