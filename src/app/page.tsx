import type { Metadata } from "next";
import Image from "next/image";
import { cookies } from "next/headers";
import { getBrand } from "@/server/services/brand";
import { resolvePhase } from "@/lib/site";
import BrandLogo from "@/components/brand/BrandLogo";
import SocialIcons from "@/components/brand/SocialIcons";
import WhatsAppLink from "@/components/brand/WhatsAppLink";
import StoreHome from "@/components/storefront/StoreHome";

/**
 * Phase 1 — Coming Soon page (FR-P1-1 to FR-P1-8).
 *
 * Structure and copy follow the client-approved design exactly:
 * header (logo left, WhatsApp icon right, thin divider), hero with the
 * hanger, then in order: COMING SOON, MORE FOR LESS., a thin divider,
 * and the supporting line. Footer: logo, social icons, copyright.
 * All text is real HTML text. The supporting line is the PRD-locked
 * line — the owner first chose the design's line, then reversed that
 * decision on 2026-11-28 (see TRACK.md decision notes).
 *
 * The window-shadow lines run across the WHOLE screen exactly as in
 * the design because the page background is built from the design
 * photograph itself, in three stacked plates cut from the same image
 * (so the shadows continue seamlessly across the joins):
 *   - coming-soon-header.jpg — design header band, logo/icon removed;
 *   - coming-soon-hero.jpg   — the hanger photograph;
 *   - coming-soon-bg.jpg     — design lower half, baked text removed.
 * The plates were colour-corrected (no blue cast) and upscaled 2x
 * from the client's design file. Server Component: no client JS.
 */

export const metadata: Metadata = {
  title: "GADE — Coming Soon",
  description:
    "GADE is coming soon. MORE FOR LESS. Quality you'd expect. Prices you'll appreciate.",
  openGraph: {
    title: "GADE — Coming Soon",
    description:
      "GADE is coming soon. MORE FOR LESS. Quality you'd expect. Prices you'll appreciate.",
    type: "website",
    images: [{ url: "/brand/gade-logo.jpg", alt: "GADE" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "GADE — Coming Soon",
    description:
      "GADE is coming soon. MORE FOR LESS. Quality you'd expect. Prices you'll appreciate.",
    images: ["/brand/gade-logo.jpg"],
  },
};

export default async function HomePage() {
  const brand = await getBrand();

  // Phase-aware home (M3): when the phase is `live`, `/` becomes the
  // storefront home; while `coming_soon`, the Phase 1 page below
  // renders exactly as approved. The database setting (brand.phase)
  // is the source of truth; the proxy's transports — the `gade_phase`
  // cookie the Brand Settings admin mirrors on save, and the
  // SITE_PHASE override — resolve the same way here so the home page
  // and the proxy can never disagree about the phase.
  const cookieStore = await cookies();
  const transportPhase = resolvePhase({
    cookiePhase: cookieStore.get("gade_phase")?.value,
    envPhase: process.env.SITE_PHASE,
  });
  if (brand.phase === "live" || transportPhase === "live") {
    return <StoreHome brand={brand} />;
  }

  return (
    <div className="fade-in flex min-h-screen flex-col bg-light-grey text-charcoal">
      <header className="relative overflow-hidden border-b border-charcoal/40">
        <Image
          src="/brand/coming-soon-header.jpg"
          alt=""
          fill
          priority
          className="object-cover"
        />
        <div className="relative mx-auto flex h-20 w-full max-w-6xl items-center justify-between px-5 sm:h-24 sm:px-10">
          <BrandLogo logoSrc={brand.logoSrc} priority className="h-11 sm:h-14" />
          <WhatsAppLink brand={brand} />
        </div>
      </header>

      <main className="relative flex flex-1 flex-col overflow-hidden">
        <div className="relative w-full">
          <Image
            src="/brand/coming-soon-hero.jpg"
            alt="A black clothes hanger hanging from a thin line against a light wall"
            width={3200}
            height={764}
            priority
            className="h-auto w-full object-cover"
          />
        </div>

        <div className="relative flex flex-1 flex-col">
          <Image
            src="/brand/coming-soon-bg.jpg"
            alt=""
            fill
            className="object-fill"
          />
          <section
            aria-label="GADE is coming soon"
            className="relative mx-auto flex w-full max-w-4xl flex-col items-center px-5 pt-6 pb-14 text-center sm:pb-20"
          >
            <h1 className="text-[2.6rem] leading-none font-extrabold tracking-tight text-black uppercase sm:text-7xl lg:text-8xl">
              COMING SOON
            </h1>
            <p className="mt-4 text-base font-medium tracking-[0.35em] text-black uppercase sm:mt-6 sm:text-2xl">
              MORE FOR LESS.
            </p>
            <div aria-hidden="true" className="mt-5 h-px w-14 bg-charcoal sm:mt-7 sm:w-16" />
            <p className="mt-5 text-sm tracking-[0.18em] text-charcoal sm:mt-7 sm:text-base">
              {"Quality you'd expect. Prices you'll appreciate."}
            </p>
            {brand.notifyForm ? (
              <p className="mt-8 text-sm text-medium-grey">
                Launch notifications will be available here soon.
              </p>
            ) : null}
          </section>

          <footer className="relative mt-auto">
            <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-1 px-5 pb-8 sm:px-10">
              <div className="flex items-center gap-2">
                <BrandLogo logoSrc={brand.logoSrc} className="h-8 sm:h-9" />
                <span aria-hidden="true" className="h-6 w-px bg-charcoal" />
                <SocialIcons brand={brand} />
              </div>
              {brand.email ? (
                <a
                  href={`mailto:${brand.email}`}
                  className="text-sm text-charcoal underline-offset-4 transition-opacity duration-200 hover:opacity-70 hover:underline"
                >
                  {brand.email}
                </a>
              ) : null}
              <p className="text-xs text-charcoal">© 2026 GADE. All rights reserved.</p>
            </div>
          </footer>
        </div>
      </main>

      {/* Owner testing shortcut: preview the live storefront exactly as
          visitors will see it (sets a per-browser preview cookie via
          the proxy). Deliberately small and quiet so it never competes
          with the design; remove after launch. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full reload required: the proxy sets the preview cookie on the document request */}
      <a
        href="/?preview=live"
        aria-label="Preview the store (testing only)"
        title="Preview the store (testing only)"
        className="fixed right-4 bottom-4 z-50 flex h-11 w-11 items-center justify-center rounded-full bg-black text-white opacity-70 shadow-none transition-opacity duration-200 hover:opacity-100"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-5 w-5"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
          />
        </svg>
      </a>
    </div>
  );
}
