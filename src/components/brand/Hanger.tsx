interface HangerProps {
  className?: string;
}

/**
 * The Phase 1 hanger illustration (FR-P1-3): a black hanger hanging from a
 * thin line, drawn as inline SVG in the locked palette (currentColor plus
 * opacity only — no colour values). It stands in for the supplied hanger
 * photograph until the finished photo asset is committed; the composition
 * follows the client-approved design: line from the top, hook, hanger,
 * soft shadow beneath.
 */
export default function Hanger({ className }: HangerProps) {
  return (
    <svg
      viewBox="0 0 600 360"
      className={className}
      role="img"
      aria-label="A black clothes hanger hanging from a line"
    >
      {/* Soft shadow beneath the hanger */}
      <ellipse cx="300" cy="306" rx="185" ry="13" fill="currentColor" opacity="0.1" />
      {/* Hanging line */}
      <line x1="300" y1="0" x2="300" y2="74" stroke="currentColor" strokeWidth="3" />
      {/* Hook */}
      <path
        d="M300 128 V92 a21 21 0 1 1 21-21"
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinecap="round"
      />
      {/* Neck */}
      <path d="M292 124 h16 l6 18 h-28 Z" fill="currentColor" />
      {/* Hanger body */}
      <path
        d="M300 138 L94 254 Q82 270 100 270 H500 Q518 270 506 254 Z"
        fill="currentColor"
      />
      {/* Bottom bar */}
      <line
        x1="150"
        y1="252"
        x2="450"
        y2="252"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
      />
    </svg>
  );
}
