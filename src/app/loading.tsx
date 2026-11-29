/**
 * Generic route loading state (audit MAJ-11): a quiet GADE pulse
 * instead of a blank screen during navigation.
 */
export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="flex min-h-[50vh] items-center justify-center"
    >
      <p className="animate-pulse text-[11px] font-semibold tracking-[0.35em] text-medium-grey uppercase">
        GADE
      </p>
    </div>
  );
}
