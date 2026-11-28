import type { BrandData } from "@/server/services/brand";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { EmailIcon, FacebookIcon, InstagramIcon, WhatsAppIcon } from "./icons";

interface SocialIconsProps {
  brand: Pick<
    BrandData,
    "instagramUrl" | "facebookUrl" | "whatsappNumber" | "whatsappPrefill" | "email"
  >;
}

const tapTarget =
  "flex h-11 w-11 items-center justify-center transition-opacity duration-200 hover:opacity-70";

/**
 * Footer contact icons (FR-P1-5, client links supplied 2026-11-28):
 * Instagram, Facebook, WhatsApp click-to-chat and email. An icon is
 * hidden when its value is empty; external links open in a new tab
 * with `rel="noopener"`, the email link uses `mailto:`.
 */
export default function SocialIcons({ brand, tone = "dark" }: SocialIconsProps & { tone?: "dark" | "light" }) {
  const whatsappUrl = buildWhatsAppUrl(brand.whatsappNumber, brand.whatsappPrefill);

  const links = [
    {
      label: "GADE on Instagram",
      url: brand.instagramUrl,
      Icon: InstagramIcon,
      external: true,
    },
    {
      label: "GADE on Facebook",
      url: brand.facebookUrl,
      Icon: FacebookIcon,
      external: true,
    },
    {
      label: "Chat with GADE on WhatsApp",
      url: whatsappUrl ?? "",
      Icon: WhatsAppIcon,
      external: true,
    },
    {
      label: `Email GADE at ${brand.email}`,
      url: brand.email ? `mailto:${brand.email}` : "",
      Icon: EmailIcon,
      external: false,
    },
  ].filter((link) => link.url.trim() !== "");

  if (links.length === 0) {
    return null;
  }

  return (
    <ul className={`flex items-center gap-1 ${tone === "light" ? "text-light-grey" : "text-charcoal"}`} aria-label="Contact GADE">
      {links.map(({ label, url, Icon, external }) => (
        <li key={label}>
          <a
            href={url}
            {...(external
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
            aria-label={label}
            className={tapTarget}
          >
            <Icon className="h-5 w-5" />
          </a>
        </li>
      ))}
    </ul>
  );
}
