import Link from "next/link";
import type { BrandData } from "@/server/services/brand";
import BrandLogo from "@/components/brand/BrandLogo";
import SocialIcons from "@/components/brand/SocialIcons";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

/**
 * Storefront footer: brand + socials, shop links, and help/contact
 * over a hairline, with the payment note and copyright row last.
 * On mobile (owner request, 2026-12-10) the footer is compact: the
 * brand block spans the top, Shop and Help sit side by side in two
 * short columns instead of one giant stacked block, padding and
 * type are smaller, and every link row is a proper tap target.
 */
export default function StoreFooter({ brand }: { brand: BrandData }) {
  const whatsapp = buildWhatsAppUrl(brand.whatsappNumber, brand.whatsappPrefill);
  const linkClass =
    "block py-1.5 text-sm text-light-grey transition-colors duration-200 hover:text-white";
  return (
    <footer className="bg-black text-white">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-x-6 gap-y-8 px-4 py-8 sm:grid-cols-3 sm:px-10 sm:py-12">
        <div className="col-span-2 sm:col-span-1">
          <BrandLogo logoSrc={brand.logoSrc} tone="light" className="h-8 sm:h-10" />
          <p className="mt-3 max-w-xs text-[13px] leading-5 text-light-grey sm:mt-4 sm:text-sm sm:leading-6">
            Minimalist clothing and accessories. Quality you&apos;d expect.
            Prices you&apos;ll appreciate.
          </p>
          <div className="mt-3 sm:mt-4">
            <SocialIcons brand={brand} tone="light" />
          </div>
        </div>
        <nav aria-label="Shop">
          <h2 className="text-[11px] font-semibold tracking-[0.25em] text-white uppercase">
            Shop
          </h2>
          <ul className="mt-2 sm:mt-3">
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
          <ul className="mt-2 sm:mt-3">
            {whatsapp ? (
              <li>
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  WhatsApp us
                </a>
              </li>
            ) : null}
            {brand.email ? (
              <li>
                <a href={`mailto:${brand.email}`} className={`${linkClass} text-[13px] break-all`}>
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
          </ul>
        </div>
      </div>
      <div className="border-t border-white/15">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-1.5 px-4 py-4 text-center sm:px-10 sm:py-5">
          <p className="text-xs text-light-grey">
            Cash on Delivery · Nationwide shipping · 7-day returns
          </p>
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
