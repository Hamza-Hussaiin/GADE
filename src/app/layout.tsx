import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: {
    default: "GADE · Coming Soon",
    template: "%s · GADE",
  },
  description: "GADE · Minimalist clothing and lifestyle store for Pakistan.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" data-phase={SITE.phase}>
      <body>{children}</body>
    </html>
  );
}
