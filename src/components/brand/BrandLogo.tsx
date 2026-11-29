import Image from "next/image";
import { isBuiltInLogo, resolveLogoSrc, type LogoTone } from "@/lib/logo";

interface BrandLogoProps {
  /** Active logo path from the brand service — never hard-code it in pages. */
  logoSrc: string;
  /**
   * Surface tone: `"dark"` (default) renders the near-black wordmark
   * for light backgrounds; `"light"` renders the cream wordmark for
   * dark/black backgrounds. Only affects the built-in assets — an
   * admin-uploaded custom logo always renders as uploaded.
   */
  tone?: LogoTone;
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
 *
 * The built-in asset is a transparent PNG wordmark (1202x274), so it
 * sits cleanly on any surface with no background box; the tone prop
 * picks the black or cream cutting of it (see src/lib/logo.ts).
 */
export default function BrandLogo({
  logoSrc,
  tone = "dark",
  className = "h-10",
  priority = false,
}: BrandLogoProps) {
  const builtIn = isBuiltInLogo(logoSrc);
  return (
    <Image
      src={resolveLogoSrc(logoSrc, tone)}
      alt="GADE"
      width={builtIn ? 1202 : 1600}
      height={builtIn ? 274 : 665}
      priority={priority}
      className={`${className} w-auto`}
    />
  );
}
