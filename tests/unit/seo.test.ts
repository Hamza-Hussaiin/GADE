import { describe, expect, it } from "vitest";
import {
  absoluteUrl,
  breadcrumbJsonLd,
  buildSeoMetadata,
  jsonLdScriptValue,
  organizationJsonLd,
  pageSeoDescription,
  productJsonLd,
  productSeoDescription,
  websiteJsonLd,
} from "@/lib/seo";
import type { CatalogProduct } from "@/server/services/catalog-types";

const product: CatalogProduct = {
  id: "product-1",
  name: "Essential Hoodie",
  slug: "essential-hoodie",
  description:
    "A heavyweight minimalist hoodie with a clean fit and soft brushed lining for everyday wear.",
  fabric: "Cotton fleece",
  careNotes: null,
  sizeGuide: null,
  sizeChartUrl: null,
  videoUrl: null,
  colours: ["Black"],
  discountPercent: 0,
  category: { id: "category-1", name: "Clothing", slug: "clothing" },
  isActive: true,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-10T00:00:00.000Z",
  variants: [
    {
      id: "variant-1",
      sku: "HOOD-BLK-M",
      size: "M",
      colour: "Black",
      pricePaisa: 220000,
      stock: 3,
      isActive: true,
    },
    {
      id: "variant-2",
      sku: "HOOD-BLK-L",
      size: "L",
      colour: "Black",
      pricePaisa: 240000,
      stock: 0,
      isActive: true,
    },
    {
      id: "variant-3",
      sku: "HOOD-OLD",
      size: "S",
      colour: "Black",
      pricePaisa: 100000,
      stock: 9,
      isActive: false,
    },
  ],
  images: [
    {
      id: "image-1",
      url: "/products/essential-hoodie.webp",
      alt: "Essential Hoodie in Black, front",
      sortOrder: 0,
      colour: "Black",
    },
  ],
};

describe("SEO canonical URLs", () => {
  it("builds every public URL on the www origin", () => {
    expect(absoluteUrl("/")).toBe("https://www.gadepk.com/");
    expect(absoluteUrl("/shop")).toBe("https://www.gadepk.com/shop");
    expect(absoluteUrl("https://gadepk.com/shop")).toBe(
      "https://www.gadepk.com/shop",
    );
    expect(absoluteUrl("https://res.cloudinary.com/example/image.webp")).toBe(
      "https://res.cloudinary.com/example/image.webp",
    );
  });

  it("emits canonical, Open Graph and Twitter metadata together", () => {
    const metadata = buildSeoMetadata({
      title: "Clothing · GADE Clothing Pakistan",
      description: "Shop clothing from GADE in Pakistan.",
      path: "/shop?category=clothing",
    });
    expect(metadata.alternates?.canonical).toBe(
      "https://www.gadepk.com/shop?category=clothing",
    );
    expect(metadata.openGraph).toMatchObject({
      type: "website",
      url: "https://www.gadepk.com/shop?category=clothing",
      siteName: "GADE",
      locale: "en_PK",
    });
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image" });
  });
});

describe("SEO descriptions", () => {
  it("uses the first real policy paragraph, not a subheading", () => {
    expect(
      pageSeoDescription(
        "## Delivery time\n\nGADE delivers across Pakistan within 2 to 5 working days.",
        "Fallback",
      ),
    ).toBe("GADE delivers across Pakistan within 2 to 5 working days.");
  });

  it("makes product descriptions price and availability aware", () => {
    const description = productSeoDescription(product);
    expect(description).toContain("Essential Hoodie by GADE");
    expect(description).toContain("From PKR 2,200");
    expect(description).toContain("In stock");
    expect(description.length).toBeLessThanOrEqual(160);
  });
});

describe("SEO structured data", () => {
  it("publishes the real organisation identity and clean profile URLs", () => {
    const data = organizationJsonLd({
      logoSrc: "/brand/gade-logo-wordmark-black.png",
      instagramUrl: "https://www.instagram.com/gade.pk?utm_source=qr",
      facebookUrl: "https://www.facebook.com/share/1DqVC3JTDL/",
      email: "gade.official01@gmail.com",
    });
    expect(data).toMatchObject({
      "@type": "Organization",
      name: "GADE",
      url: "https://www.gadepk.com/",
      logo: "https://www.gadepk.com/brand/gade-logo-wordmark-black.png",
      email: "gade.official01@gmail.com",
      sameAs: [
        "https://www.instagram.com/gade.pk",
        "https://www.facebook.com/share/1DqVC3JTDL/",
      ],
    });
  });

  it("points website search at the real shop search parameter", () => {
    expect(websiteJsonLd().potentialAction.target.urlTemplate).toBe(
      "https://www.gadepk.com/shop?q={search_term_string}",
    );
  });

  it("never fabricates a rating and ignores inactive variants", () => {
    const withoutReviews = productJsonLd(product, { average: 0, count: 0 });
    expect(withoutReviews).not.toHaveProperty("aggregateRating");
    expect(withoutReviews.offers).toMatchObject({
      priceCurrency: "PKR",
      lowPrice: 2200,
      highPrice: 2400,
      offerCount: 2,
      availability: "https://schema.org/InStock",
    });

    const withReviews = productJsonLd(product, { average: 4.5, count: 2 });
    expect(withReviews.aggregateRating).toMatchObject({
      ratingValue: "4.5",
      reviewCount: 2,
    });
  });

  it("publishes the discounted sale price in offers and description", () => {
    const discounted = { ...product, discountPercent: 10 };
    const data = productJsonLd(discounted, { average: 0, count: 0 });
    expect(data.offers).toMatchObject({
      priceCurrency: "PKR",
      lowPrice: 1980,
      highPrice: 2160,
    });
    expect(data.offers?.offers.map((offer) => offer.price)).toEqual([
      1980, 2160,
    ]);
    expect(productSeoDescription(discounted)).toContain("From PKR 1,980.");
  });

  it("builds a four-level breadcrumb on canonical URLs", () => {
    const data = breadcrumbJsonLd(product);
    expect(data.itemListElement.map((item) => item.name)).toEqual([
      "Home",
      "Shop",
      "Clothing",
      "Essential Hoodie",
    ]);
    expect(data.itemListElement[3].item).toBe(
      "https://www.gadepk.com/shop/essential-hoodie",
    );
  });

  it("escapes script-closing text inside JSON-LD", () => {
    expect(jsonLdScriptValue({ name: "</script>" })).not.toContain(
      "</script>",
    );
  });
});
