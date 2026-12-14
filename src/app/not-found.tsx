import type { Metadata } from "next";
import { NO_INDEX_ROBOTS } from "@/lib/seo";
import Link from "next/link";
import BrandLogo from "@/components/brand/BrandLogo";
import { getBrand } from "@/server/services/brand";
import { buttonClass } from "@/components/forms";

export const metadata: Metadata = {
  title: "Page not found",
  robots: NO_INDEX_ROBOTS,
};

/**
 * Branded 404 (audit MAJ-11): previously every bad or stale URL —
 * product links above all — landed on the framework's default
 * unstyled page with no way back into the store.
 */
export default async function NotFound() {
  const brand = await getBrand();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-white px-5 text-center text-charcoal">
      <BrandLogo logoSrc={brand.logoSrc} tone="dark" className="h-9" />
      <p className="mt-10 text-[11px] font-semibold tracking-[0.3em] text-medium-grey uppercase">
        Error 404
      </p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-black sm:text-4xl">
        This page does not exist.
      </h1>
      <p className="mt-3 max-w-md text-sm text-charcoal">
        The link may be old or the address mistyped. Everything we sell
        is one click away.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link href="/shop" className={buttonClass}>
          Shop all products
        </Link>
        <Link
          href="/"
          className="inline-block border border-charcoal/30 px-7 py-3 text-xs font-semibold tracking-[0.18em] text-charcoal uppercase transition-colors duration-200 hover:border-black hover:text-black"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}
