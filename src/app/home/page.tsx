import type { Metadata } from "next";
import { cookies } from "next/headers";
import { permanentRedirect, redirect } from "next/navigation";
import { getBrand } from "@/server/services/brand";
import { getCurrentUser } from "@/server/auth/session";
import { resolvePhase } from "@/lib/site";
import StoreHome from "@/components/storefront/StoreHome";
import {
  GADE_HOME_DESCRIPTION,
  GADE_HOME_TITLE,
  NO_INDEX_FOLLOW_ROBOTS,
  buildSeoMetadata,
} from "@/lib/seo";

/**
 * The storefront home under its own address (owner rule, 2026-12-03).
 *
 * `/` is the landing: while the phase is coming_soon it shows the
 * Coming Soon page to everyone, signed in or not, exactly as the
 * owner wants his domain to land. But pressing Home in the shop
 * header after logging in must bring the real home — so while the
 * phase is coming_soon, the header's Home link and logo point here
 * instead of `/` (at live phase they point to `/` again, which then
 * renders this same home).
 *
 * SEO: once live, `/home` is only a legacy duplicate of `/`, so it
 * permanently redirects there. Before launch it is a private preview,
 * canonicalised to `/` and kept out of the index.
 *
 * Access mirrors the rest of the storefront: the proxy already
 * redirects anonymous visitors here to `/` during coming_soon, and
 * this page repeats the check with a properly validated session so
 * the rule does not rest on the proxy's cookie-presence pass alone.
 */

export const metadata: Metadata = buildSeoMetadata({
  title: GADE_HOME_TITLE,
  description: GADE_HOME_DESCRIPTION,
  path: "/",
  robots: NO_INDEX_FOLLOW_ROBOTS,
});

export default async function StoreHomePage() {
  const brand = await getBrand();
  const cookieStore = await cookies();
  const transportPhase = resolvePhase({
    cookiePhase: cookieStore.get("gade_phase")?.value,
  });
  const storeIsLive = brand.phase === "live" || transportPhase === "live";
  if (storeIsLive) {
    permanentRedirect("/");
  }
  const allowed = (await getCurrentUser()) !== null;
  if (!allowed) {
    redirect("/");
  }
  return <StoreHome />;
}
