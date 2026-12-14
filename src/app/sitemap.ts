import type { MetadataRoute } from "next";
import * as catalog from "@/server/services/catalog";
import * as pagesService from "@/server/services/pages";
import { absoluteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

function latest(values: Array<string | null | undefined>): Date | undefined {
  const timestamps = values
    .filter((value): value is string => Boolean(value))
    .map((value) => new Date(value).getTime())
    .filter((value) => Number.isFinite(value));
  return timestamps.length > 0 ? new Date(Math.max(...timestamps)) : undefined;
}

/**
 * Sitemap (FR-SHOP-7): every indexable storefront URL on the canonical
 * www origin — home, shop, active category landings, active products
 * and public info pages. Hidden products never appear. Lastmod comes
 * from real catalogue/page edit timestamps, never from request time,
 * so the file does not claim the whole store changed on every crawl.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories, pages] = await Promise.all([
    catalog.listAllActiveProducts(),
    catalog.listCategories(),
    pagesService.listResolvedPages(),
  ]);
  const activeCategories = categories.filter((category) => category.isActive);
  const catalogueLastModified = latest([
    ...products.map((product) => product.updatedAt),
    ...activeCategories.map((category) => category.updatedAt),
  ]);

  return [
    {
      url: absoluteUrl("/"),
      lastModified: catalogueLastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: absoluteUrl("/shop"),
      lastModified: catalogueLastModified,
      changeFrequency: "daily",
      priority: 0.9,
    },
    ...activeCategories.map((category) => ({
      url: absoluteUrl(`/shop?category=${encodeURIComponent(category.slug)}`),
      lastModified: latest([
        category.updatedAt,
        ...products
          .filter((product) => product.category.slug === category.slug)
          .map((product) => product.updatedAt),
      ]),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...products.map((product) => ({
      url: absoluteUrl(`/shop/${product.slug}`),
      lastModified: latest([product.updatedAt]),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...pages.map((page) => ({
      url: absoluteUrl(`/pages/${page.slug}`),
      // Untouched drafted defaults have no honest edit date; omit
      // lastmod rather than inventing one.
      lastModified: latest([page.updatedAt]),
      changeFrequency: "monthly" as const,
      priority: 0.4,
    })),
  ];
}
