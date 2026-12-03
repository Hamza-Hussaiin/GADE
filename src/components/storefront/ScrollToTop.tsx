"use client";

import { useEffect } from "react";

/**
 * The product page always opens at the top (owner report,
 * 2026-12-03). The framework already scrolls up on navigation in the
 * common case, but a browser that restores a remembered scroll
 * position late — after the streamed content and images settle —
 * could leave the visitor looking at the bottom of the page. This
 * makes the behaviour deterministic: manual scroll restoration while
 * the page is mounted, and a scroll to the top on mount, once more
 * after the first frame, and once after a short settle delay.
 */
export default function ScrollToTop() {
  useEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    const frame = requestAnimationFrame(() => window.scrollTo(0, 0));
    const timer = setTimeout(() => window.scrollTo(0, 0), 400);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      history.scrollRestoration = previous;
    };
  }, []);
  return null;
}
