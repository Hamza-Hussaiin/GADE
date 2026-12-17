import { StarIcon } from "@/components/icons";

/**
 * Read-only star rating display (owner polish 2026-12-15, fractional
 * fill added 2026-12-18 for shop card averages). One star treatment
 * everywhere reviews appear: filled near black up to the rating,
 * outlined medium grey for the rest, matching the review form
 * selector. A fractional rating clips the partial star at the exact
 * percentage, so a 4.5 average shows four full stars and one half
 * star. Monochrome only, per the locked palette: black, never yellow.
 */
export default function Stars({
  rating,
  starClassName = "h-4 w-4",
  ariaLabel,
}: {
  rating: number;
  starClassName?: string;
  /** Full label for assistive tech; defaults to "Rated X out of 5". */
  ariaLabel?: string;
}) {
  const clamped = Math.max(0, Math.min(5, rating));
  const display = Number.isInteger(clamped)
    ? String(clamped)
    : clamped.toFixed(1);
  return (
    <span
      role="img"
      aria-label={ariaLabel ?? `Rated ${display} out of 5`}
      className="inline-flex items-center gap-0.5"
    >
      {[1, 2, 3, 4, 5].map((value) => {
        const fill = Math.max(0, Math.min(1, clamped - (value - 1)));
        if (fill >= 1) {
          return (
            <StarIcon
              key={value}
              filled
              className={`${starClassName} shrink-0 text-black`}
            />
          );
        }
        if (fill <= 0) {
          return (
            <StarIcon
              key={value}
              className={`${starClassName} shrink-0 text-medium-grey`}
            />
          );
        }
        return (
          <span
            key={value}
            className="relative inline-flex shrink-0"
            aria-hidden="true"
          >
            <StarIcon
              className={`${starClassName} shrink-0 text-medium-grey`}
            />
            <span
              className="absolute inset-y-0 left-0 overflow-hidden"
              style={{ width: `${fill * 100}%` }}
            >
              <StarIcon
                filled
                className={`${starClassName} max-w-none shrink-0 text-black`}
              />
            </span>
          </span>
        );
      })}
    </span>
  );
}
