"use client";

import Link from "next/link";
import { buttonClass } from "@/components/forms";

/**
 * Branded runtime error boundary (audit MAJ-11): a failure shows a
 * GADE page with a retry, not the framework default.
 */
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-white px-5 text-center text-charcoal">
      <p className="text-[11px] font-semibold tracking-[0.3em] text-medium-grey uppercase">
        Something went wrong
      </p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-black sm:text-4xl">
        We hit a snag.
      </h1>
      <p className="mt-3 max-w-md text-sm text-charcoal">
        Please try again. If it keeps happening, reach us on WhatsApp
        from the footer of any page.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={reset} className={buttonClass}>
          Try again
        </button>
        <Link
          href="/"
          className="inline-block border border-charcoal/30 px-7 py-3 text-xs font-semibold tracking-[0.18em] text-charcoal uppercase transition-colors duration-200 hover:border-black hover:text-black"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}
