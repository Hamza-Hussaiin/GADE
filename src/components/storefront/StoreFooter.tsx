import type { BrandData } from "@/server/services/brand";
import BrandLogo from "@/components/brand/BrandLogo";
import SocialIcons from "@/components/brand/SocialIcons";

/**
 * Storefront footer (M3): the same brand footer as Phase 1 — logo,
 * social/contact icons, contact email, copyright (FR-P1-6 pattern).
 */
export default function StoreFooter({ brand }: { brand: BrandData }) {
  return (
    <footer className="border-t border-charcoal/20 bg-light-grey">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-1 px-5 py-8 sm:px-10">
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
        <p className="text-xs text-charcoal">
          © 2026 GADE. All rights reserved.
        </p>
        {brand.phase === "coming_soon" ? (
          <p className="mt-2 text-xs text-medium-grey">
            You are previewing the store before launch.{" "}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full reload required: the proxy clears the preview cookie on the document request */}
            <a href="/?preview=off" className="underline underline-offset-4 hover:text-black">
              Exit preview
            </a>
          </p>
        ) : null}
      </div>
    </footer>
  );
}
