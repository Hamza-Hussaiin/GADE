import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getBrand } from "@/server/services/brand";
import { getCurrentUser } from "@/server/auth/session";
import { resolvePhase } from "@/lib/site";
import StoreHome from "@/components/storefront/StoreHome";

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
 * Access mirrors the rest of the storefront: the proxy already
 * redirects anonymous visitors here to `/` during coming_soon, and
 * this page repeats the check with a properly validated session so
 * the rule does not rest on the proxy's cookie-presence pass alone.
 */

const STORE_DESCRIPTION =
  "Minimalist clothing and lifestyle store for Pakistan. Quality you'd expect. Prices you'll appreciate.";

export const metadata: Metadata = {
  title: "GADE · Minimalist Clothing",
  description: STORE_DESCRIPTION,
  openGraph: {
    title: "GADE · Minimalist Clothing",
    description: STORE_DESCRIPTION,
    type: "website",
    images: [{ url: "/brand/gade-logo-wordmark-black.png", alt: "GADE" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "GADE · Minimalist Clothing",
    description: STORE_DESCRIPTION,
    images: ["/brand/gade-logo-wordmark-black.png"],
  },
};

export default async function StoreHomePage() {
  const brand = await getBrand();
  const cookieStore = await cookies();
  const transportPhase = resolvePhase({
    cookiePhase: cookieStore.get("gade_phase")?.value,
  });
  const allowed =
    brand.phase === "live" ||
    transportPhase === "live" ||
    (await getCurrentUser()) !== null;
  if (!allowed) {
    redirect("/");
  }
  return <StoreHome />;
}
