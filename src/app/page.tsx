import type { Metadata } from "next";
import Image from "next/image";
import { getBrand } from "@/server/services/brand";
import BrandLogo from "@/components/brand/BrandLogo";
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

/**
 * Window-shadow bands across the WHOLE page, as in the design — the
 * photograph only carries them behind the hanger, so the same soft
 * diagonal bands continue behind the header, the copy and the footer.
 * Palette greys with opacity only, edges blurred to match the soft
 * shadows in the photograph (this replicates the photo's shadows; it
 * is not a colour gradient).
 */
function PageShadows() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <svg
        className="h-full w-full text-charcoal"
        viewBox="0 0 1600 1600"
        preserveAspectRatio="xMidYMin slice"
        focusable="false"
      >
        <defs>
          <filter id="page-shadow-blur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="30" />
          </filter>
        </defs>
        <g filter="url(#page-shadow-blur)" fill="currentColor">
          <polygon points="1050,-100 1420,-100 620,1700 250,1700" opacity="0.07" />
          <polygon points="1520,-100 1700,-100 900,1700 720,1700" opacity="0.09" />
          <polygon points="700,-100 860,-100 60,1700 -100,1700" opacity="0.05" />
          <polygon points="1750,300 1750,560 350,1700 150,1700" opacity="0.045" />
          <polygon points="1750,1050 1750,1230 1050,1700 900,1700" opacity="0.05" />
        </g>
      </svg>
    </div>
  );
}

export default async function HomePage() {
  const brand = await getBrand();

  return (
    <div className="fade-in relative flex min-h-screen flex-col bg-light-grey text-charcoal">
      <PageShadows />
      <header className="relative border-b border-charcoal/40">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:h-20 sm:px-10">
          <BrandLogo logoSrc={brand.logoSrc} priority className="h-8 sm:h-10" />
          <WhatsAppLink brand={brand} />
        </div>
      </header>

      <main className="relative flex-1 overflow-hidden">
        {/*
          Hero: the real photograph from the client-approved design
          (public/brand/coming-soon-hero.jpg, 1600x382), full-bleed so
          the wall shadows run edge to edge exactly as in the design.
          Below the photograph, PageShadows continues the same shadow
          bands over the rest of the screen.
        */}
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
  );
}
