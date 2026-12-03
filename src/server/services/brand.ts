import { unlink } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import {
  cloudinaryCloudName,
  isOwnCloudinaryUrl,
  savePublicFile,
  savePublicVideoFile,
} from "@/server/storage";
import type { BrandAsset } from "@prisma/client";
import { getDb } from "@/server/db";
import { isSitePhase, type SitePhase } from "@/lib/site";
import { LOGO_SRC_DARK, LOGO_SRC_LIGHT } from "@/lib/logo";
import { logAudit } from "@/server/auth/audit";
import { AuthError } from "@/server/auth/permissions";
import type { BrandSettingsInput } from "@/server/auth/validation";

/**
 * Brand service (slice P1.1, ARCHITECTURE.md section 7).
 *
 * Everything brand-related is data, not code: logo, WhatsApp number,
 * social URLs and the site phase come from the `site_settings` table
 * through this service. Until a database is connected — and whenever a
 * read fails — the typed defaults below are used, so the Phase 1 page
 * always builds and renders. The admin write path (settings updates,
 * logo versions in `brand_assets`, rollback) lives at the bottom of
 * this file — P1.3, delivered with M1.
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
  /** Home page video URL (owner request, 2026-12-03); "" means no
   * video, and the home page renders exactly as it did before. */
  homeVideoUrl: string;
  /** The paragraph under the home page banner heading (owner
   * request, 2026-12-03): editable in Brand Settings; the default
   * below is the original wording, restored by saving an empty box. */
  heroText: string;
  /** The home page banner picture (owner request, 2026-12-03):
   * replaceable in Brand Settings; the default is the built-in
   * photograph, restored by removing the uploaded one. */
  heroImageUrl: string;
}

/** The built-in home page banner photograph. */
export const DEFAULT_HERO_IMAGE_URL = "/brand/home-hero.webp";

/** The original home page banner paragraph. */
export const DEFAULT_HERO_TEXT =
  "Quality you'd expect. Prices you'll appreciate. Minimal pieces in black, white and grey, made to be worn every day.";

/**
 * Light cutting of the default logo: the cream transparent
 * wordmark rendered by <BrandLogo tone="light" /> on dark/black
 * surfaces. The mapping between the two built-in cuttings lives in
 * `src/lib/logo.ts` (`resolveLogoSrc`); `logoSrc` itself always stores
 * the dark (default) cutting or an admin-uploaded path.
 */
export const DEFAULT_LOGO_SRC_LIGHT = LOGO_SRC_LIGHT;

export const DEFAULT_BRAND: BrandData = {
  // Transparent wordmark (no background box) since 2026-11-29; the
  // original black-background JPEG survives only as LEGACY_LOGO_SRC in
  // src/lib/logo.ts so older stored `logo_src` values still resolve.
  logoSrc: LOGO_SRC_DARK,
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
  homeVideoUrl: "",
  heroText: DEFAULT_HERO_TEXT,
  heroImageUrl: DEFAULT_HERO_IMAGE_URL,
};

/** Raw `site_settings` values, keyed as stored in the database. */
export type SettingsMap = Readonly<Record<string, unknown>>;

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function nonEmpty(value: unknown): string | undefined {
  const text = asString(value);
  return text !== undefined && text.trim() !== "" ? text : undefined;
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
    homeVideoUrl: asString(settings["home_video_url"]) ?? defaults.homeVideoUrl,
    // An empty stored hero value means "back to the original", so it
    // falls back to the default instead of rendering blank.
    heroText: nonEmpty(settings["home_hero_text"]) ?? defaults.heroText,
    heroImageUrl:
      nonEmpty(settings["home_hero_image_url"]) ?? defaults.heroImageUrl,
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

/* ------------------------------------------------------------------ */
/* Brand Settings admin write path (P1.3, delivered with M1).          */
/* Every mutation is guarded by `requirePermission("brand.manage")`    */
/* in the calling Server Action and recorded in the audit log here.    */
/* ------------------------------------------------------------------ */

/** Logo versions retained per kind (FR-BRAND-6). */
export const LOGO_VERSIONS_KEPT = 10;

function requireDb() {
  const db = getDb();
  if (!db) {
    throw new AuthError(
      "UNAVAILABLE",
      "Brand settings are unavailable until a database is connected.",
    );
  }
  return db;
}

async function upsertSetting(
  db: NonNullable<ReturnType<typeof getDb>>,
  key: string,
  value: unknown,
): Promise<void> {
  await db.siteSetting.upsert({
    where: { key },
    create: { key, value: value as object },
    update: { value: value as object },
  });
}

/**
 * Save the Brand Settings form: WhatsApp number/prefill, social URLs,
 * contact email and the site phase switch (FR-BRAND-7). Audit-logged
 * with the old and new values.
 */
export async function updateBrandSettings(
  actorId: string,
  input: BrandSettingsInput,
): Promise<void> {
  const db = requireDb();
  const before = await getBrand();

  await upsertSetting(db, "whatsapp_number", input.whatsappNumber);
  await upsertSetting(db, "whatsapp_prefill", input.whatsappPrefill);
  await upsertSetting(db, "instagram_url", input.instagramUrl);
  await upsertSetting(db, "facebook_url", input.facebookUrl);
  await upsertSetting(db, "contact_email", input.contactEmail);
  await upsertSetting(db, "phase", input.phase);

  await logAudit({
    actorId,
    action: "brand.settings.update",
    entity: "brand",
    oldValue: {
      whatsappNumber: before.whatsappNumber,
      whatsappPrefill: before.whatsappPrefill,
      instagramUrl: before.instagramUrl,
      facebookUrl: before.facebookUrl,
      email: before.email,
      phase: before.phase,
    },
    newValue: { ...input, email: input.contactEmail },
  });
}

/** All stored logo versions, newest first. [] without a database. */
export async function listLogoVersions(): Promise<BrandAsset[]> {
  const db = getDb();
  if (!db) {
    return [];
  }
  try {
    return await db.brandAsset.findMany({
      where: { kind: "logo" },
      orderBy: { version: "desc" },
    });
  } catch {
    return [];
  }
}

export interface LogoUpload {
  data: Uint8Array;
  mime: string;
  /** File extension without a dot, e.g. "png". */
  extension: string;
  width?: number;
  height?: number;
}

/** Map a stored logo's public path to its file under `public/`. */
function publicFilePath(storageKey: string): string {
  return path.join(process.cwd(), "public", storageKey.replace(/^\//, ""));
}

/**
 * Store a new logo version: writes the file under `public/brand/` with
 * a versioned name, creates the BrandAsset row, makes it the active
 * logo everywhere (the `logo_src` setting), prunes to the last
 * LOGO_VERSIONS_KEPT versions, and audit-logs the change.
 */
export async function saveLogoUpload(
  actorId: string,
  upload: LogoUpload,
): Promise<BrandAsset> {
  const db = requireDb();

  const latest = await db.brandAsset.findFirst({
    where: { kind: "logo" },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const storageKey = `/brand/logo-v${version}.${upload.extension}`;
  // Shared storage driver (audit MAJ-18): the stored value is the
  // local path in development or the Cloudinary URL in production.
  // (Version pruning below only unlinks local /brand/logo-vN files;
  // remote versions stay in the media library.)
  const storedUrl = await savePublicFile(storageKey, upload.data);

  await db.brandAsset.updateMany({
    where: { kind: "logo" },
    data: { isActive: false },
  });
  const asset = await db.brandAsset.create({
    data: {
      kind: "logo",
      version,
      storageKey: storedUrl,
      mime: upload.mime,
      width: upload.width,
      height: upload.height,
      isActive: true,
      createdBy: actorId,
    },
  });
  await upsertSetting(db, "logo_src", storedUrl);

  // Prune old versions (rows + their files), keeping the newest 10.
  const stale = await db.brandAsset.findMany({
    where: { kind: "logo" },
    orderBy: { version: "desc" },
    skip: LOGO_VERSIONS_KEPT,
  });
  for (const old of stale) {
    await db.brandAsset.delete({ where: { id: old.id } });
    if (/^\/brand\/logo-v\d+\./.test(old.storageKey)) {
      await unlink(publicFilePath(old.storageKey)).catch(() => undefined);
    }
  }

  await logAudit({
    actorId,
    action: "brand.logo.upload",
    entity: "brand_asset",
    entityId: asset.id,
    newValue: { version, storageKey },
  });
  return asset;
}

/**
 * Roll back to a previously uploaded logo version (FR-BRAND-6):
 * makes it active and points `logo_src` at it. Audit-logged.
 */
export async function rollbackLogo(
  actorId: string,
  version: number,
): Promise<BrandAsset> {
  const db = requireDb();
  const asset = await db.brandAsset.findUnique({
    where: { kind_version: { kind: "logo", version } },
  });
  if (!asset) {
    throw new AuthError("VALIDATION", `Logo version ${version} not found.`);
  }
  const before = await getBrand();

  await db.brandAsset.updateMany({
    where: { kind: "logo" },
    data: { isActive: false },
  });
  const active = await db.brandAsset.update({
    where: { id: asset.id },
    data: { isActive: true },
  });
  await upsertSetting(db, "logo_src", asset.storageKey);

  await logAudit({
    actorId,
    action: "brand.logo.rollback",
    entity: "brand_asset",
    entityId: asset.id,
    oldValue: { logoSrc: before.logoSrc },
    newValue: { version, storageKey: asset.storageKey },
  });
  return active;
}

/* ------------------------------------------------------------------ */
/* Home page video (owner request, 2026-12-03). One video, shown on   */
/* the store home under the hero. Stored as the `home_video_url`      */
/* setting: empty means no video, and the home page renders exactly   */
/* as it did before the feature existed. Removing the video clears    */
/* the setting, which restores that same view. The two entry points   */
/* mirror the product video: file bytes for local storage, and a      */
/* checked Cloudinary URL for the direct browser upload the live      */
/* site uses.                                                         */
/* ------------------------------------------------------------------ */

export interface HomeVideoUpload {
  data: Uint8Array;
  extension: string;
}

export async function saveHomeVideo(
  actorId: string,
  upload: HomeVideoUpload,
): Promise<string> {
  const db = requireDb();
  const before = await getBrand();
  const unique = `${Date.now()}-${randomBytes(8).toString("hex")}`;
  const storageKey = `/brand/home-video-${unique}.${upload.extension}`;
  const url = await savePublicVideoFile(storageKey, upload.data);
  await upsertSetting(db, "home_video_url", url);
  await logAudit({
    actorId,
    action: "brand.home_video.upload",
    entity: "brand",
    oldValue: { homeVideoUrl: before.homeVideoUrl },
    newValue: { homeVideoUrl: url },
  });
  return url;
}

export async function setHomeVideoUrl(
  actorId: string,
  url: string,
): Promise<string> {
  const db = requireDb();
  const cloudName = cloudinaryCloudName();
  if (!cloudName || !isOwnCloudinaryUrl(url, cloudName)) {
    throw new AuthError(
      "VALIDATION",
      "That video address is not from this store's Cloudinary account.",
    );
  }
  const before = await getBrand();
  await upsertSetting(db, "home_video_url", url);
  await logAudit({
    actorId,
    action: "brand.home_video.upload",
    entity: "brand",
    oldValue: { homeVideoUrl: before.homeVideoUrl },
    newValue: { homeVideoUrl: url },
  });
  return url;
}

export async function deleteHomeVideo(actorId: string): Promise<void> {
  const db = requireDb();
  const before = await getBrand();
  await upsertSetting(db, "home_video_url", "");
  await logAudit({
    actorId,
    action: "brand.home_video.delete",
    entity: "brand",
    oldValue: { homeVideoUrl: before.homeVideoUrl },
    newValue: { homeVideoUrl: "" },
  });
}

/* ------------------------------------------------------------------ */
/* Home page banner text + picture (owner request, 2026-12-03). The  */
/* paragraph under the banner heading and the banner photograph are  */
/* editable in Brand Settings. Both live in site_settings; an empty  */
/* stored value resolves back to the original wording / photograph   */
/* (see resolveBrand), so clearing the text box or removing the      */
/* uploaded picture restores the banner exactly as it was.           */
/* ------------------------------------------------------------------ */

export async function saveHeroText(
  actorId: string,
  text: string,
): Promise<void> {
  const db = requireDb();
  const before = await getBrand();
  const value = text.trim();
  await upsertSetting(db, "home_hero_text", value);
  await logAudit({
    actorId,
    action: "brand.hero_text.save",
    entity: "brand",
    oldValue: { heroText: before.heroText },
    newValue: { heroText: value === "" ? DEFAULT_HERO_TEXT : value },
  });
}

export interface HeroImageUpload {
  data: Uint8Array;
  extension: string;
}

export async function saveHeroImage(
  actorId: string,
  upload: HeroImageUpload,
): Promise<string> {
  const db = requireDb();
  const before = await getBrand();
  const unique = `${Date.now()}-${randomBytes(8).toString("hex")}`;
  const storageKey = `/brand/home-hero-${unique}.${upload.extension}`;
  const url = await savePublicFile(storageKey, upload.data);
  await upsertSetting(db, "home_hero_image_url", url);
  await logAudit({
    actorId,
    action: "brand.hero_image.upload",
    entity: "brand",
    oldValue: { heroImageUrl: before.heroImageUrl },
    newValue: { heroImageUrl: url },
  });
  return url;
}

export async function deleteHeroImage(actorId: string): Promise<void> {
  const db = requireDb();
  const before = await getBrand();
  await upsertSetting(db, "home_hero_image_url", "");
  await logAudit({
    actorId,
    action: "brand.hero_image.delete",
    entity: "brand",
    oldValue: { heroImageUrl: before.heroImageUrl },
    newValue: { heroImageUrl: DEFAULT_HERO_IMAGE_URL },
  });
}
