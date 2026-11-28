import type { Metadata } from "next";
import { getBrand } from "@/server/services/brand";
import BrandLogo from "@/components/brand/BrandLogo";
import Hanger from "@/components/brand/Hanger";
import SocialIcons from "@/components/brand/SocialIcons";
import WhatsAppLink from "@/components/brand/WhatsAppLink";

/**
 * Phase 1 — Coming Soon page (FR-P1-1 to FR-P1-8).
 *
 * Structure and copy follow the client-approved design exactly:
 * header (logo left, WhatsApp icon right, thin divider), hero on Light
 * Grey with the hanger, then in order: COMING SOON, MORE FOR LESS., a thin
 * divider, and the supporting line. Footer: logo, social icons, copyright.
 * All text is real HTML text. The supporting line is the design's line —
 * an owner decision recorded in TRACK.md, which outranks the PRD copy.
 *
 * Server Component: no client JavaScript. Brand data comes from the brand
 * service and falls back to defaults when no database is connected.
 */

export const metadata: Metadata = {
  title: "GADE — Coming Soon",
  description:
    "GADE is coming soon. MORE FOR LESS. A new perspective on everyday fashion.",
  openGraph: {
    title: "GADE — Coming Soon",
    description:
      "GADE is coming soon. MORE FOR LESS. A new perspective on everyday fashion.",
    type: "website",
    images: [{ url: "/brand/gade-logo.jpg", alt: "GADE" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "GADE — Coming Soon",
    description:
      "GADE is coming soon. MORE FOR LESS. A new perspective on everyday fashion.",
    images: ["/brand/gade-logo.jpg"],
  },
};

/** Soft diagonal window-shadow bands, palette greys with opacity only. */
function ShadowBands() {
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full text-charcoal"
      viewBox="0 0 1440 900"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <polygon points="880,0 1080,0 760,900 560,900" fill="currentColor" opacity="0.04" />
      <polygon points="1180,0 1290,0 970,900 860,900" fill="currentColor" opacity="0.05" />
      <polygon points="1440,180 1440,330 420,900 250,900" fill="currentColor" opacity="0.035" />
      <polygon points="1440,560 1440,650 830,900 720,900" fill="currentColor" opacity="0.04" />
    </svg>
  );
}

export default async function HomePage() {
  const brand = await getBrand();

  return (
    <div className="fade-in flex min-h-screen flex-col bg-light-grey text-charcoal">
      <header className="border-b border-charcoal/40 bg-light-grey">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:h-20 sm:px-10">
          <BrandLogo logoSrc={brand.logoSrc} priority className="h-8 sm:h-10" />
          <WhatsAppLink brand={brand} />
        </div>
      </header>

      <main className="relative flex-1 overflow-hidden">
        <ShadowBands />
        <section
          aria-label="GADE is coming soon"
          className="relative mx-auto flex w-full max-w-4xl flex-col items-center px-5 pt-2 pb-14 text-center sm:pb-20"
        >
          <Hanger className="h-36 w-auto text-black sm:h-52" />
          <h1 className="mt-2 text-[2.6rem] leading-none font-extrabold tracking-tight text-black uppercase sm:mt-4 sm:text-7xl lg:text-8xl">
            COMING SOON
          </h1>
          <p className="mt-4 text-base font-medium tracking-[0.35em] text-black uppercase sm:mt-6 sm:text-2xl">
            MORE FOR LESS.
          </p>
          <div aria-hidden="true" className="mt-5 h-px w-14 bg-charcoal sm:mt-7 sm:w-16" />
          <p className="mt-5 text-sm tracking-[0.18em] text-charcoal sm:mt-7 sm:text-base">
            A new perspective on everyday fashion.
          </p>
          {brand.notifyForm ? (
            <p className="mt-8 text-sm text-medium-grey">
              Launch notifications will be available here soon.
            </p>
          ) : null}
        </section>
      </main>

      <footer className="relative">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-1 px-5 pb-8 sm:px-10">
          <div className="flex items-center gap-2">
            <BrandLogo logoSrc={brand.logoSrc} className="h-8 sm:h-9" />
            <span aria-hidden="true" className="h-6 w-px bg-charcoal" />
            <SocialIcons brand={brand} />
          </div>
          <p className="text-xs text-charcoal">© 2026 GADE. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
