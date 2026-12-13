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
  // The Content-Security-Policy itself is set per request by
  // src/proxy.ts (it carries the script nonce); it intentionally does
  // not live here, where only static headers belong.
];

const nextConfig: NextConfig = {
  // Audit MIN-25: no framework advertising header.
  poweredByHeader: false,
  experimental: {
    serverActions: {
      // Owner fix (2026-12-03): the framework default caps a Server
      // Action body at 1 MB, and the product forms ARE server actions
      // carrying picture files — so any real phone photo (2 to 5 MB)
      // killed the whole submission before the app's own validation
      // (5 MB per picture, up to 5 pictures) ever ran, and the owner
      // could not list a product with pictures at all. 30 MB covers
      // the app's own maximum (5 × 5 MB plus the form fields and
      // multipart overhead); the per-file checks still apply.
      bodySizeLimit: "30mb",
    },
    // The proxy sits in front of every Server Action and has its own
    // 10 MB default. Without this matching limit it truncated large
    // product forms before the action ran, which surfaced as the
    // generic error page. The create form also shrinks large photo
    // sets in the browser because the live host caps requests lower.
    proxyClientMaxBodySize: "30mb",
  },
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
