import type { Metadata } from "next";
import type { ReactNode } from "react";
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

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" data-phase={SITE.phase} className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
