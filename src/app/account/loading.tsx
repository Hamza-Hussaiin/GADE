/**
 * Account loading skeleton (audit MAJ-11).
 */
export default function AccountLoading() {
  return (
    <div role="status" aria-label="Loading your account" className="animate-pulse">
      <div className="h-8 w-56 bg-charcoal/10" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="border border-charcoal/10 bg-white p-5">
            <div className="h-4 w-1/2 bg-charcoal/10" />
            <div className="mt-3 h-3 w-3/4 bg-charcoal/10" />
          </div>
        ))}
      </div>
    </div>
  );
}
