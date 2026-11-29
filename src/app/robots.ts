import type { MetadataRoute } from "next";

/**
 * Robots rules (FR-SHOP-7, final slice): the storefront is indexable
 * once live; account, checkout, admin and auth flows never are.
 */
export default function robots(): MetadataRoute.Robots {
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/account",
          "/checkout",
          "/cart",
          "/login",
          "/signup",
          "/forgot-password",
          "/reset-password",
          "/change-password",
          "/verify-email",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
