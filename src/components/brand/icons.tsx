/**
 * Monochrome social / contact icons (slice P1.1).
 *
 * Inline SVGs drawn in `currentColor` only — no colour values, so the
 * locked palette is inherited from the surrounding text colour.
 */

interface IconProps {
  className?: string;
}

export function WhatsAppIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {/* Speech bubble with tail */}
      <path
        d="M24 5a19 19 0 0 0-16.4 28.3L5 43l10-2.5A19 19 0 1 0 24 5Z"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Handset */}
      <path
        fill="currentColor"
        transform="translate(13.5 13.5) scale(0.041)"
        d="M164.9 24.6c-7.7-18.6-28-28.5-47.4-23.2l-88 24C12.1 30.2 0 46 0 64 0 311.4 200.6 512 448 512c18 0 33.8-12.1 38.6-29.5l24-88c5.3-19.4-4.6-39.7-23.2-47.4l-96-40c-16.3-6.8-35.2-2.1-46.3 11.6L304.7 368C234.3 334.7 177.3 277.7 144 207.3L193.3 167c13.7-11.1 18.4-30 11.6-46.3l-40-96z"
      />
    </svg>
  );
}

export function InstagramIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="6"
        y="6"
        width="36"
        height="36"
        rx="10"
        stroke="currentColor"
        strokeWidth="2.6"
      />
      <circle cx="24" cy="24" r="8.5" stroke="currentColor" strokeWidth="2.6" />
      <circle cx="34.5" cy="13.5" r="2.2" fill="currentColor" />
    </svg>
  );
}

export function EmailIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="5"
        y="10"
        width="38"
        height="28"
        stroke="currentColor"
        strokeWidth="2.6"
      />
      <path
        d="M7 13l17 13 17-13"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FacebookIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 320 512"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M80 299.3V512h116V299.3h86.5l18-97.8H196V166.9c0-51.7 20.3-71.5 72.7-71.5 16.3 0 29.4.4 37 1.2V7.9C291.4 4 256.4 0 236.2 0 129.3 0 80 50.5 80 159.4v42.1H14v97.8H80z" />
    </svg>
  );
}
