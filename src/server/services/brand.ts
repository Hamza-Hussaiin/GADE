import { getDb } from "@/server/db";
import { isSitePhase, type SitePhase } from "@/lib/site";

/**
 * Brand service (slice P1.1, ARCHITECTURE.md section 7).
 *
 * Everything brand-related is data, not code: logo, WhatsApp number,
 * social URLs and the site phase come from the `site_settings` table
 * through this service. Until a database is connected — and whenever a
 * read fails — the typed defaults below are used, so the Phase 1 page
 * always builds and renders. Slice P1.3 adds the admin write path, logo
 * versions in `brand_assets`, and cache revalidation on change.
 */

export interface BrandData {
  /** Path/URL of the active logo, rendered only through <BrandLogo />. */
  logoSrc: string;
  /** WhatsApp number in international format; "" until the client supplies it. */
  whatsappNumber: string;
  /** Prefilled WhatsApp message. */
  whatsappPrefill: string;
  /** Instagram profile URL; "" hides the icon (FR-P1-5). */
  instagramUrl: string;
  /** Facebook page URL; "" hides the icon (FR-P1-5). */
  facebookUrl: string;
  /** Public contact email; "" hides the email link. */
  email: string;
  /** Active site phase, switched by the Super Admin (FR-BRAND-7). */
  phase: SitePhase;
  /** "Notify me" form flag (FR-P1-7) — off by default. */
  notifyForm: boolean;
}

export const DEFAULT_BRAND: BrandData = {
  logoSrc: "/brand/gade-logo.jpg",
  // Client-supplied 2026-11-28: 03001896186 in international format,
  // as wa.me requires (FR-P1-2).
  whatsappNumber: "923001896186",
  whatsappPrefill: "Hello GADE, I have a question about your launch.",
  // Client-supplied URLs (2026-11-28).
  instagramUrl:
    "https://www.instagram.com/gade.pk?utm_source=qr&dmpr=bDR1ZGkzMzNmY3Nk",
  facebookUrl: "https://www.facebook.com/share/1DqVC3JTDL/",
  email: "gade.official01@gmail.com",
  phase: "coming_soon",
  notifyForm: false,
};

/** Raw `site_settings` values, keyed as stored in the database. */
export type SettingsMap = Readonly<Record<string, unknown>>;

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/**
 * Merge a settings map over the defaults. Pure and synchronous so it can
 * be unit-tested without a database.
 */
export function resolveBrand(
  settings: SettingsMap,
  defaults: BrandData = DEFAULT_BRAND,
): BrandData {
  const phase = settings["phase"];
  return {
    logoSrc: asString(settings["logo_src"]) ?? defaults.logoSrc,
    whatsappNumber:
      asString(settings["whatsapp_number"]) ?? defaults.whatsappNumber,
    whatsappPrefill:
      asString(settings["whatsapp_prefill"]) ?? defaults.whatsappPrefill,
    instagramUrl: asString(settings["instagram_url"]) ?? defaults.instagramUrl,
    facebookUrl: asString(settings["facebook_url"]) ?? defaults.facebookUrl,
    email: asString(settings["contact_email"]) ?? defaults.email,
    phase: isSitePhase(phase) ? phase : defaults.phase,
    notifyForm:
      typeof settings["coming_soon.notify_form"] === "boolean"
        ? settings["coming_soon.notify_form"]
        : defaults.notifyForm,
  };
}

/**
 * Read the current brand data. Attempts a database read only when
 * DATABASE_URL is configured; any failure falls back to the defaults.
 */
export async function getBrand(): Promise<BrandData> {
  const db = getDb();
  if (!db) {
    return DEFAULT_BRAND;
  }
  try {
    const rows = await db.siteSetting.findMany();
    const settings: Record<string, unknown> = {};
    for (const row of rows) {
      settings[row.key] = row.value;
    }
    return resolveBrand(settings);
  } catch {
    return DEFAULT_BRAND;
  }
}
