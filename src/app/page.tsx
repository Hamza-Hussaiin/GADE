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

const COMING_SOON_DESCRIPTION =
  "GADE is coming soon. MORE FOR LESS. Quality you'd expect. Prices you'll appreciate.";
const STORE_DESCRIPTION =
  "Minimalist clothing and lifestyle store for Pakistan. Quality you'd expect. Prices you'll appreciate.";
const LOGO_IMAGE = {
  url: "/brand/gade-logo-wordmark-black.png",
  alt: "GADE",
};

/**
 * Which home this request gets (M3; owner rule corrected 2026-12-03).
 * When the phase is `live`, `/` is the storefront home; while
 * `coming_soon`, the Phase 1 page below renders exactly as approved —
 * for EVERYONE, signed in or not. The database setting (brand.phase)
 * is the source of truth; the proxy's only transport — the
 * `gade_phase` cookie (Brand Settings mirror / `?preview=live`) —
 * resolves the same way here so the home page and the proxy can
 * never disagree about the phase.
 *
 * The owner's rule, in his words: the domain "should land to coming
 * soon, not the home, but pressing home after loging in should bring
 * to home". So landing on gadepk.com always shows Coming Soon until
 * launch, and the storefront home ALSO lives at `/home`, which is
 * where the shop header's Home link and logo point while the phase
 * is coming_soon (see StoreHeader and src/app/home/page.tsx). An
 * earlier round briefly let a signed-in session flip `/` itself to
 * the store; the owner rejected that because opening his own domain
 * then showed him the shop instead of the Coming Soon landing.
 */
async function homeShowsStore(): Promise<boolean> {
  const brand = await getBrand();
  const cookieStore = await cookies();
  const transportPhase = resolvePhase({
    cookiePhase: cookieStore.get("gade_phase")?.value,
  });
  return brand.phase === "live" || transportPhase === "live";
}

export async function generateMetadata(): Promise<Metadata> {
  // The tab title and social cards follow the same decision as the
  // page itself: while the store home renders, nothing may keep
  // calling it "Coming Soon" (owner fix, 2026-12-03).
  if (await homeShowsStore()) {
    return {
      title: "GADE · Minimalist Clothing",
      description: STORE_DESCRIPTION,
      openGraph: {
        title: "GADE · Minimalist Clothing",
        description: STORE_DESCRIPTION,
        type: "website",
        images: [LOGO_IMAGE],
      },
      twitter: {
        card: "summary_large_image",
        title: "GADE · Minimalist Clothing",
        description: STORE_DESCRIPTION,
        images: [LOGO_IMAGE.url],
      },
    };
  }
  return {
    title: "GADE · Coming Soon",
    description: COMING_SOON_DESCRIPTION,
    openGraph: {
      title: "GADE · Coming Soon",
      description: COMING_SOON_DESCRIPTION,
      type: "website",
      images: [LOGO_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: "GADE · Coming Soon",
      description: COMING_SOON_DESCRIPTION,
      images: [LOGO_IMAGE.url],
    },
  };
}

export default async function HomePage() {
  const brand = await getBrand();

  if (await homeShowsStore()) {
    return <StoreHome />;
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
          <BrandLogo logoSrc={brand.logoSrc} tone="dark" priority className="h-11 sm:h-14" />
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
                <BrandLogo logoSrc={brand.logoSrc} tone="dark" className="h-8 sm:h-9" />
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

    </div>
  );
}
