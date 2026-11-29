import Link from "next/link";
import type { BrandData } from "@/server/services/brand";
import BrandLogo from "@/components/brand/BrandLogo";
import SocialIcons from "@/components/brand/SocialIcons";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

/**
 * Storefront footer (M3, redesigned 2026-11-29): three quiet columns —
 * brand + socials, shop links, and help/contact — over a hairline, with
 * the copyright row last. Policy pages arrive with M6; until then help
 * links go to the real contact channels instead of dead pages.
 */
export default function StoreFooter({ brand }: { brand: BrandData }) {
  const whatsapp = buildWhatsAppUrl(brand.whatsappNumber, brand.whatsappPrefill);
  const linkClass =
    "text-sm text-light-grey transition-colors duration-200 hover:text-white";
  return (
    <footer className="bg-black text-white">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-12 sm:grid-cols-3 sm:px-10">
        <div>
          <BrandLogo logoSrc={brand.logoSrc} tone="light" className="h-9 sm:h-10" />
          <p className="mt-4 max-w-xs text-sm leading-6 text-light-grey">
            Minimalist clothing and accessories. Quality you&apos;d expect.
            Prices you&apos;ll appreciate.
          </p>
          <div className="mt-4">
            <SocialIcons brand={brand} tone="light" />
          </div>
        </div>
        <nav aria-label="Shop">
          <h2 className="text-[11px] font-semibold tracking-[0.25em] text-white uppercase">
            Shop
          </h2>
          <ul className="mt-4 space-y-2.5">
            <li><Link href="/shop" className={linkClass}>All products</Link></li>
            <li><Link href="/shop?category=clothing" className={linkClass}>Clothing</Link></li>
            <li><Link href="/shop?category=accessories" className={linkClass}>Accessories</Link></li>
            <li><Link href="/cart" className={linkClass}>Cart</Link></li>
            <li><Link href="/account/orders" className={linkClass}>Track your order</Link></li>
          </ul>
        </nav>
        <div>
          <h2 className="text-[11px] font-semibold tracking-[0.25em] text-white uppercase">
            Help
          </h2>
          <ul className="mt-4 space-y-2.5">
            {whatsapp ? (
              <li>
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  WhatsApp us
                </a>
              </li>
            ) : null}
            {brand.email ? (
              <li>
                <a href={`mailto:${brand.email}`} className={linkClass}>
                  {brand.email}
                </a>
              </li>
            ) : null}
            <li><Link href="/account" className={linkClass}>Your account</Link></li>
            <li><Link href="/pages/shipping" className={linkClass}>Shipping and delivery</Link></li>
            <li><Link href="/pages/returns" className={linkClass}>Returns and exchanges</Link></li>
            <li><Link href="/pages/faq" className={linkClass}>FAQ</Link></li>
            <li><Link href="/pages/contact" className={linkClass}>Contact us</Link></li>
            <li><Link href="/pages/privacy" className={linkClass}>Privacy policy</Link></li>
            <li><Link href="/pages/terms" className={linkClass}>Terms of service</Link></li>
            <li>
              <span className="text-sm text-light-grey">
                Cash on Delivery · Nationwide shipping · 7-day returns
              </span>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/15">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-1 px-5 py-5 sm:px-10">
          <p className="text-xs text-medium-grey">© 2026 GADE. All rights reserved.</p>
          {brand.phase === "coming_soon" ? (
            <p className="text-xs text-medium-grey">
              You are previewing the store before launch.{" "}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full reload required: the proxy clears the preview cookie on the document request */}
              <a href="/?preview=off" className="font-medium text-light-grey transition-colors duration-200 hover:text-white">
                Exit preview
              </a>
            </p>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
