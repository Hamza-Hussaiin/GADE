import type { MetadataRoute } from "next";
import { GADE_HOME_DESCRIPTION, GADE_SOCIAL_IMAGE } from "@/lib/seo";

/** Installable-store manifest using the existing GADE wordmark asset. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GADE Clothing Pakistan",
    short_name: "GADE",
    description: GADE_HOME_DESCRIPTION,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "white",
    theme_color: "black",
    lang: "en-PK",
    icons: [
      {
        src: GADE_SOCIAL_IMAGE.url,
        sizes: `${GADE_SOCIAL_IMAGE.width}x${GADE_SOCIAL_IMAGE.height}`,
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
