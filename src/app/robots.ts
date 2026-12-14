import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

/**
 * Robots rules (FR-SHOP-7, final slice): the storefront is indexable
 * once live; account, checkout, admin and auth flows never are.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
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
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
