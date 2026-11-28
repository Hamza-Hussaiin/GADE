import type { BrandData } from "@/server/services/brand";
import { FacebookIcon, InstagramIcon } from "./icons";

interface SocialIconsProps {
  brand: Pick<BrandData, "instagramUrl" | "facebookUrl">;
}

const tapTarget =
  "flex h-11 w-11 items-center justify-center text-charcoal transition-opacity duration-200 hover:opacity-70";

/**
 * Footer social icons (FR-P1-5). An icon is hidden when its URL is empty;
 * links open in a new tab with `rel="noopener"`.
 */
export default function SocialIcons({ brand }: SocialIconsProps) {
  const links = [
    {
      label: "GADE on Instagram",
      url: brand.instagramUrl,
      Icon: InstagramIcon,
      iconClassName: "h-5 w-5",
    },
    {
      label: "GADE on Facebook",
      url: brand.facebookUrl,
      Icon: FacebookIcon,
      iconClassName: "h-5 w-5",
    },
  ].filter((link) => link.url.trim() !== "");

  if (links.length === 0) {
    return null;
  }

  return (
    <ul className="flex items-center gap-1" aria-label="GADE on social media">
      {links.map(({ label, url, Icon, iconClassName }) => (
        <li key={label}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={label}
            className={tapTarget}
          >
            <Icon className={iconClassName} />
          </a>
        </li>
      ))}
    </ul>
  );
}
