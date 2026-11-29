import type { Metadata } from "next";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { Inter } from "next/font/google";
import "./globals.css";
import { SITE } from "@/lib/site";

// Audit MIN-14: Inter was declared in the theme but never loaded, so
// every visitor silently fell back to a system font. next/font
// self-hosts it and exposes the family as a CSS variable.
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const DESCRIPTION =
  "GADE · Minimalist clothing and lifestyle store for Pakistan.";

export const metadata: Metadata = {
  // Audit MAJ-12: without metadataBase, Open Graph image URLs cannot
  // be absolutised and social cards break.
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: {
    default: "GADE · Coming Soon",
    template: "%s · GADE",
  },
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "GADE",
    title: "GADE",
    description: DESCRIPTION,
    images: [{ url: "/brand/gade-logo-wordmark-black.png", alt: "GADE" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "GADE",
    description: DESCRIPTION,
    images: ["/brand/gade-logo-wordmark-black.png"],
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
    <html lang="en" data-phase={SITE.phase} className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
