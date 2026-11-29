/**
 * Shop loading skeleton (audit MAJ-11): grey blocks in the product
 * grid shape while the catalogue loads.
 */
export default function ShopLoading() {
  return (
    <div role="status" aria-label="Loading products" className="animate-pulse">
      <div className="h-8 w-48 bg-charcoal/10" />
      <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i}>
            <div className="aspect-[4/5] bg-charcoal/10" />
            <div className="mt-3 h-3 w-3/4 bg-charcoal/10" />
            <div className="mt-2 h-3 w-1/3 bg-charcoal/10" />
          </div>
        ))}
      </div>
    </div>
  );
}
