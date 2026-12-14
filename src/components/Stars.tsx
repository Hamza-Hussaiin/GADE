import { StarIcon } from "@/components/icons";

/**
 * Read-only star rating display (owner polish 2026-12-15). One star
 * treatment everywhere reviews appear: filled near black up to the
 * rating, outlined medium grey for the rest, matching the review
 * form selector. Monochrome only, per the locked palette.
 */
export default function Stars({
  rating,
  starClassName = "h-4 w-4",
}: {
  rating: number;
  starClassName?: string;
}) {
  const filled = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span
      role="img"
      aria-label={`Rated ${rating} out of 5`}
      className="inline-flex items-center gap-0.5"
    >
      {[1, 2, 3, 4, 5].map((value) => (
        <StarIcon
          key={value}
          filled={value <= filled}
          className={`${starClassName} ${
            value <= filled ? "text-black" : "text-medium-grey"
          }`}
        />
      ))}
    </span>
  );
}
