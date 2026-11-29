import type { NextConfig } from "next";

/**
 * GADE — Next.js App Router configuration.
 *
 * Security headers (NFR-SEC-1, final slice) are applied to every
 * response: MIME sniffing off, framing denied (the packing slip and
 * label print from same origin pages, not frames), referrer policy
 * and a restrictive permissions policy. A full Content Security
 * Policy is deliberately NOT enforced yet: Next injects inline
 * runtime scripts, and an enforced CSP needs nonce plumbing. Since
 * the 2026-11-30 audit pass (MIN-28) a Report-Only policy ships
 * instead, so violations surface in browser consoles without
 * breaking anything while the enforced policy is prepared.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  {
    key: "Content-Security-Policy-Report-Only",
    value:
      "default-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  },
];

const nextConfig: NextConfig = {
  // Audit MIN-25: no framework advertising header.
  poweredByHeader: false,
  images: {
    // Audit MIN-25: let the optimiser emit AVIF first (smaller than
    // WebP for the product photography), WebP as the fallback.
    formats: ["image/avif", "image/webp"],
    // Audit MAJ-18: uploaded media may live on Cloudinary in
    // production; allow the optimiser to serve it.
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
