import { SITE } from "@/lib/site";

/**
 * Scaffold placeholder (slice S0.1).
 * This is NOT the Coming Soon page — that is slice P1.2 (FR-P1-1..FR-P1-8).
 * No colour values are used here; design tokens arrive in slice S0.2.
 */
export default function HomePage() {
  return (
    <main>
      <h1>{SITE.name}</h1>
      <p>
        The GADE scaffold is running. The Coming Soon page arrives in slice
        P1.2.
      </p>
    </main>
  );
}
