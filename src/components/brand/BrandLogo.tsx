import Image from "next/image";

interface BrandLogoProps {
  /** Active logo path from the brand service — never hard-code it in pages. */
  logoSrc: string;
  /** Fixed render height (Tailwind class); width always follows the aspect. */
  className?: string;
  priority?: boolean;
}

/**
 * The GADE wordmark (FR-BRAND-3, FR-BRAND-5).
 *
 * The logo is ALWAYS this component rendering the uploaded asset at a
 * fixed height with automatic width — the brand name is never typed as
 * styled text to stand in for the logo (AGENTS.md section 2.1).
 */
export default function BrandLogo({
  logoSrc,
  className = "h-10",
  priority = false,
}: BrandLogoProps) {
  return (
    <Image
      src={logoSrc}
      alt="GADE"
      width={1600}
      height={665}
      priority={priority}
      className={`${className} w-auto`}
    />
  );
}
