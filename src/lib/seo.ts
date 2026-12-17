import type { Metadata } from "next";
import { resolveLogoSrc } from "@/lib/logo";
import { effectivePricePaisa, formatPKR } from "@/lib/money";
import type { CatalogProduct } from "@/server/services/catalog-types";

/**
 * Search and social metadata foundations.
 *
 * The public store has one canonical origin. Apex, preview and local
 * URLs must never compete with it in search results, so canonical,
 * sitemap, robots and structured-data URLs are built from this origin
 * rather than from whichever deployment happened to render the page.
 * APP_URL still controls transactional email links; it does not decide
 * the store's public identity.
 */

export const CANONICAL_ORIGIN = "https://www.gadepk.com";
export const GADE_TAGLINE =
  "Quality you'd expect. Prices you'll appreciate.";
export const GADE_HOME_TITLE = "GADE Clothing Pakistan · Minimalist Essentials";
export const GADE_HOME_DESCRIPTION =
  "Shop GADE clothing in Pakistan. Minimalist everyday essentials with cash on delivery and nationwide delivery. Quality you'd expect. Prices you'll appreciate.";
export const GADE_SHOP_TITLE = "Shop GADE Clothing in Pakistan";
export const GADE_SHOP_DESCRIPTION =
  "Shop minimalist GADE clothing and accessories in Pakistan, with cash on delivery and nationwide delivery. Quality you'd expect. Prices you'll appreciate.";
export const GADE_SOCIAL_IMAGE = {
  url: "/brand/gade-logo-wordmark-black.png",
  alt: "GADE clothing Pakistan",
  width: 1202,
  height: 274,
} as const;

export const NO_INDEX_ROBOTS: NonNullable<Metadata["robots"]> = {
  index: false,
  follow: false,
  googleBot: {
    index: false,
    follow: false,
    noimageindex: true,
  },
};

export const NO_INDEX_FOLLOW_ROBOTS: NonNullable<Metadata["robots"]> = {
  index: false,
  follow: true,
  googleBot: {
    index: false,
    follow: true,
  },
};

/** Resolve a site path or an already-public asset URL to an absolute URL. */
export function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    try {
      const url = new URL(pathOrUrl);
      // The apex domain redirects to www in production. Normalise it
      // here too so a stored asset or brand URL cannot split signals.
      if (url.hostname === "gadepk.com") {
        url.protocol = "https:";
        url.hostname = "www.gadepk.com";
      }
      return url.toString();
    } catch {
      return pathOrUrl;
    }
  }
  const path = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${CANONICAL_ORIGIN}${path}`;
}

/** Plain, single-line copy suitable for a meta description. */
export function cleanSeoText(value: string): string {
  return value
    .replace(/^##\s+/gm, "")
    .replace(/[*_`>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Truncate at a word boundary without leaving a dangling fragment. */
export function truncateSeoText(value: string, maxLength = 160): string {
  const clean = cleanSeoText(value);
  if (clean.length <= maxLength) return clean;
  const clipped = clean.slice(0, maxLength + 1);
  const boundary = clipped.lastIndexOf(" ");
  return (boundary > maxLength * 0.6 ? clipped.slice(0, boundary) : clean.slice(0, maxLength))
    .replace(/[\s,;:]+$/, "")
    .trim();
}

/**
 * A policy/info description from the first real paragraph, skipping
 * markdown-style subheadings that would otherwise become the snippet.
 */
export function pageSeoDescription(body: string, fallback: string): string {
  const paragraph = body
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .find((block) => block && !block.startsWith("## "));
  return truncateSeoText(paragraph ?? fallback);
}

interface SeoMetadataInput {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  imageAlt?: string;
  /** Product pages add og:type=product manually; Next has no product type. */
  omitOpenGraphType?: boolean;
  robots?: Metadata["robots"];
}

/**
 * One consistent metadata shape for every indexable storefront page:
 * self-referencing www canonical, complete Open Graph and Twitter
 * cards, and the Pakistan English locale.
 */
export function buildSeoMetadata({
  title,
  description,
  path,
  image,
  imageAlt,
  omitOpenGraphType = false,
  robots,
}: SeoMetadataInput): Metadata {
  const canonical = absoluteUrl(path);
  const socialImage = image
    ? { url: absoluteUrl(image), alt: imageAlt ?? title }
    : { ...GADE_SOCIAL_IMAGE, url: absoluteUrl(GADE_SOCIAL_IMAGE.url) };

  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    ...(robots ? { robots } : {}),
    openGraph: {
      ...(omitOpenGraphType ? {} : { type: "website" as const }),
      url: canonical,
      siteName: "GADE",
      locale: "en_PK",
      title,
      description,
      images: [socialImage],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [socialImage.url],
    },
  };
}

export interface SeoBrand {
  logoSrc: string;
  instagramUrl: string;
  facebookUrl: string;
  email: string;
}

function publicProfileUrl(value: string): string | null {
  if (!value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    // Tracking parameters from a QR/share link are not part of the
    // profile identity and should not be published as sameAs.
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

export function organizationJsonLd(brand: SeoBrand) {
  const sameAs = [brand.instagramUrl, brand.facebookUrl]
    .map(publicProfileUrl)
    .filter((url): url is string => Boolean(url));
  const email = brand.email.trim();

  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${CANONICAL_ORIGIN}/#organization`,
    name: "GADE",
    alternateName: ["GADE Clothing Pakistan", "gadepk.com"],
    url: `${CANONICAL_ORIGIN}/`,
    logo: absoluteUrl(resolveLogoSrc(brand.logoSrc, "dark")),
    description: GADE_HOME_DESCRIPTION,
    slogan: GADE_TAGLINE,
    ...(email.includes("@") ? { email } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(email.includes("@")
      ? {
          contactPoint: {
            "@type": "ContactPoint",
            contactType: "customer service",
            email,
            areaServed: "PK",
          },
        }
      : {}),
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${CANONICAL_ORIGIN}/#website`,
    name: "GADE",
    alternateName: ["GADE Clothing Pakistan", "gadepk.com"],
    url: `${CANONICAL_ORIGIN}/`,
    inLanguage: "en-PK",
    publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${CANONICAL_ORIGIN}/shop?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

function activeVariants(product: CatalogProduct) {
  return product.variants.filter((variant) => variant.isActive);
}

export function productSeoDescription(product: CatalogProduct): string {
  const variants = activeVariants(product);
  const lowestPrice =
    variants.length > 0
      ? Math.min(
          ...variants.map((variant) =>
            effectivePricePaisa(variant.pricePaisa, product.discountPercent),
          ),
        )
      : null;
  const availability =
    variants.length === 0
      ? ""
      : variants.some((variant) => variant.stock > 0)
        ? " In stock with cash on delivery in Pakistan."
        : " Currently sold out at GADE in Pakistan.";
  const price = lowestPrice === null ? "" : ` From ${formatPKR(lowestPrice)}.`;
  const suffix = `${price}${availability}`;
  const lead = `${product.name} by GADE. `;
  const room = Math.max(0, 160 - lead.length - suffix.length);
  const detail = truncateSeoText(product.description, room);
  return `${lead}${detail}${suffix}`.replace(/\s+/g, " ").trim();
}

export interface RatingSummaryLike {
  average: number;
  count: number;
}

export function productJsonLd(
  product: CatalogProduct,
  summary: RatingSummaryLike,
) {
  const variants = activeVariants(product);
  const productUrl = absoluteUrl(`/shop/${product.slug}`);
  // Offers carry the sale price customers actually pay.
  const prices = variants.map(
    (variant) =>
      effectivePricePaisa(variant.pricePaisa, product.discountPercent) / 100,
  );

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${productUrl}#product`,
    name: product.name,
    description: cleanSeoText(product.description),
    url: productUrl,
    category: product.category.name,
    ...(product.colours.length > 0 ? { color: product.colours } : {}),
    ...(product.fabric ? { material: product.fabric } : {}),
    ...(product.images.length > 0
      ? { image: product.images.map((image) => absoluteUrl(image.url)) }
      : {}),
    ...(variants.length === 1 ? { sku: variants[0].sku } : {}),
    brand: {
      "@type": "Brand",
      "@id": `${CANONICAL_ORIGIN}/#organization`,
      name: "GADE",
    },
    // Ratings are published only from real approved reviews. A product
    // with no reviews deliberately has no aggregateRating block.
    ...(summary.count > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: summary.average.toFixed(1),
            reviewCount: summary.count,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    ...(variants.length > 0
      ? {
          offers: {
            "@type": "AggregateOffer",
            url: productUrl,
            priceCurrency: "PKR",
            lowPrice: Math.min(...prices),
            highPrice: Math.max(...prices),
            offerCount: variants.length,
            availability: variants.some((variant) => variant.stock > 0)
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
            offers: variants.map((variant) => ({
              "@type": "Offer",
              sku: variant.sku,
              url: productUrl,
              priceCurrency: "PKR",
              price:
                effectivePricePaisa(
                  variant.pricePaisa,
                  product.discountPercent,
                ) / 100,
              availability:
                variant.stock > 0
                  ? "https://schema.org/InStock"
                  : "https://schema.org/OutOfStock",
              itemCondition: "https://schema.org/NewCondition",
            })),
          },
        }
      : {}),
  };
}

export function breadcrumbJsonLd(product: CatalogProduct) {
  const items = [
    { name: "Home", item: `${CANONICAL_ORIGIN}/` },
    { name: "Shop", item: absoluteUrl("/shop") },
    {
      name: product.category.name,
      item: absoluteUrl(`/shop?category=${encodeURIComponent(product.category.slug)}`),
    },
    {
      name: product.name,
      item: absoluteUrl(`/shop/${product.slug}`),
    },
  ];

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.item,
    })),
  };
}

/** JSON-LD that cannot break out of its script element. */
export function jsonLdScriptValue(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
