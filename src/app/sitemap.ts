import type { MetadataRoute } from "next";
import * as catalog from "@/server/services/catalog";
import { PAGE_DEFINITIONS } from "@/lib/page-defaults";

export const dynamic = "force-dynamic";

/**
 * Sitemap (FR-SHOP-7, completed in the final slice A to Z pass).
 * Absolute URLs need APP_URL (the store domain); until it is set the
 * sitemap is served relative to the deployment origin by Next.
 * Product and page entries only make sense once the phase is live;
 * they are listed anyway so the file is correct at launch, and the
 * Coming Soon phase keeps them unreachable until then.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  const now = new Date();
  const products = await catalog.listAllActiveProducts();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/shop`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    ...products.map((product) => ({
      url: `${base}/shop/${product.slug}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...PAGE_DEFINITIONS.map((page) => ({
      url: `${base}/pages/${page.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.4,
    })),
  ];
}
