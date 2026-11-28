import type { BrandData } from "@/server/services/brand";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { WhatsAppIcon } from "./icons";

interface WhatsAppLinkProps {
  brand: Pick<BrandData, "whatsappNumber" | "whatsappPrefill">;
  className?: string;
}

const tapTarget =
  "flex h-14 w-14 items-center justify-center text-black transition-opacity duration-200 hover:opacity-70";

/**
 * WhatsApp contact icon (FR-P1-1, FR-P1-2).
 *
 * The icon is always shown in the Phase 1 header. When a number is
 * configured it links to `https://wa.me/<number>` with the prefilled
 * message, opening in a new tab / the WhatsApp app; until the client
 * supplies the number it renders as a non-linked icon.
 */
export default function WhatsAppLink({ brand, className }: WhatsAppLinkProps) {
  const url = buildWhatsAppUrl(brand.whatsappNumber, brand.whatsappPrefill);
  const classes = className ? `${tapTarget} ${className}` : tapTarget;

  if (!url) {
    return (
      <span role="img" aria-label="WhatsApp" className={classes}>
        <WhatsAppIcon className="h-10 w-10" />
      </span>
    );
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with GADE on WhatsApp"
      className={classes}
    >
      <WhatsAppIcon className="h-10 w-10" />
    </a>
  );
}
