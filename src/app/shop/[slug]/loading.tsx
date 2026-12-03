/**
 * Product page loading skeleton. The /shop segment's own skeleton is
 * a product GRID; without one of its own here, opening a product
 * flashed that grid with the page footer visible beneath it while
 * the product loaded — which read as "the page opens at the footer"
 * (owner report, 2026-12-03). This skeleton has the product page's
 * own shape and enough height to keep the footer below the fold.
 */
export default function ProductLoading() {
  return (
    <div role="status" aria-label="Loading product" className="animate-pulse">
      <div className="h-4 w-56 bg-charcoal/10" />
      <div className="mt-6 grid gap-10 lg:grid-cols-2">
        <div className="aspect-[4/5] bg-charcoal/10" />
        <div>
          <div className="h-9 w-3/4 bg-charcoal/10" />
          <div className="mt-3 h-4 w-1/3 bg-charcoal/10" />
          <div className="mt-8 border-t border-charcoal/15 pt-4">
            <div className="h-6 w-1/4 bg-charcoal/10" />
            <div className="mt-5 flex gap-2">
              <div className="h-10 w-20 bg-charcoal/10" />
              <div className="h-10 w-20 bg-charcoal/10" />
              <div className="h-10 w-20 bg-charcoal/10" />
            </div>
            <div className="mt-6 h-11 w-44 bg-charcoal/10" />
          </div>
          <div className="mt-8 space-y-3">
            <div className="h-3 w-full bg-charcoal/10" />
            <div className="h-3 w-5/6 bg-charcoal/10" />
            <div className="h-3 w-2/3 bg-charcoal/10" />
          </div>
        </div>
      </div>
      <div className="min-h-[24vh]" />
    </div>
  );
}
