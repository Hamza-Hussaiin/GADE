import type { Metadata } from "next";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { Inter } from "next/font/google";
import "./globals.css";
import { SITE } from "@/lib/site";
import {
  CANONICAL_ORIGIN,
  GADE_HOME_DESCRIPTION,
  GADE_HOME_TITLE,
  GADE_SOCIAL_IMAGE,
  absoluteUrl,
} from "@/lib/seo";

// Audit MIN-14: Inter was declared in the theme but never loaded, so
// every visitor silently fell back to a system font. next/font
// self-hosts it and exposes the family as a CSS variable.
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  // One canonical public origin for every deployment. Without this,
  // apex, preview and local URLs can split search and social signals.
  metadataBase: new URL(CANONICAL_ORIGIN),
  title: {
    default: GADE_HOME_TITLE,
    template: "%s · GADE",
  },
  description: GADE_HOME_DESCRIPTION,
  applicationName: "GADE",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      {
        url: GADE_SOCIAL_IMAGE.url,
        type: "image/png",
        sizes: `${GADE_SOCIAL_IMAGE.width}x${GADE_SOCIAL_IMAGE.height}`,
      },
    ],
    shortcut: [GADE_SOCIAL_IMAGE.url],
    apple: [
      {
        url: GADE_SOCIAL_IMAGE.url,
        type: "image/png",
        sizes: `${GADE_SOCIAL_IMAGE.width}x${GADE_SOCIAL_IMAGE.height}`,
      },
    ],
  },
  openGraph: {
    type: "website",
    url: absoluteUrl("/"),
    siteName: "GADE",
    locale: "en_PK",
    title: GADE_HOME_TITLE,
    description: GADE_HOME_DESCRIPTION,
    images: [
      { ...GADE_SOCIAL_IMAGE, url: absoluteUrl(GADE_SOCIAL_IMAGE.url) },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: GADE_HOME_TITLE,
    description: GADE_HOME_DESCRIPTION,
    images: [absoluteUrl(GADE_SOCIAL_IMAGE.url)],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  // Reading the request headers opts every page into dynamic
  // rendering. That is deliberate (audit MIN-28): the CSP nonce is
  // per-request, and Next can only stamp it onto a page's scripts when
  // the page renders per request — statically prerendered pages (cart,
  // checkout, the 404 shell) shipped nonceless scripts that the
  // enforced policy rightly blocked. The pages that lose static
  // rendering are per-user pages anyway.
  await headers();
  return (
    <html lang="en-PK" data-phase={SITE.phase} className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
