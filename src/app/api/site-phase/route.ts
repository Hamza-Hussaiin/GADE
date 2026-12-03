import { NextResponse } from "next/server";
import { getBrand } from "@/server/services/brand";

export const dynamic = "force-dynamic";

/**
 * The site's real phase, read from the database, for the proxy.
 *
 * The proxy (src/proxy.ts) runs before routing and cannot read the
 * database itself; for years it inferred the phase from the
 * `gade_phase` cookie alone. That cookie only ever exists in the
 * browser that saved Brand Settings or opened the preview URL — so
 * after the owner flips the store live, every other visitor would
 * still be gated at the Coming Soon redirect and could never open
 * the shop, let alone order. The proxy now asks this route for the
 * database phase (and caches the answer for a few seconds). The
 * phase is public information — it is visible in what the site
 * serves anyway — so the route needs no guard.
 */
export async function GET() {
  const brand = await getBrand();
  return NextResponse.json({ phase: brand.phase });
}
