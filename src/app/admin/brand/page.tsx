import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import * as brandService from "@/server/services/brand";
import BrandLogo from "@/components/brand/BrandLogo";
import {
  buttonClass,
  cardClass,
  formErrorClass,
  headingClass,
  inputClass,
  labelClass,
  secondaryButtonClass,
} from "@/components/forms";
import SavedNotice from "@/components/SavedNotice";
import {
  deleteHeroImageAction,
  deleteHomeVideoAction,
  rollbackLogoAction,
  saveHeroTextAction,
  updateBrandSettingsAction,
  uploadHeroImageAction,
  uploadLogoAction,
} from "./actions";
import HomeVideoUpload from "./HomeVideoUpload";
import { isRemoteStorage } from "@/server/storage";

export const metadata: Metadata = {
  title: "Brand settings",
  description: "GADE brand settings: logo, contact channels and site phase.",
};

export const dynamic = "force-dynamic";

function formatDateTime(value: Date): string {
  return value.toLocaleString("en-GB", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/**
 * Brand Settings admin (P1.3, delivered with M1; FR-BRAND-6/7).
 * Guarded by `brand.manage` here and again in every action. All
 * mutations are audit-logged by the brand service.
 */
export default async function AdminBrandPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const { notice, error } = await searchParams;

  if (!hasPermission(user, "brand.manage")) {
    return (
      <div>
        <h1 className={headingClass}>Brand settings</h1>
        <p className={`${formErrorClass} mt-6`} role="alert">
          You do not have permission to manage brand settings
          (brand.manage).
        </p>
      </div>
    );
  }

  const brand = await brandService.getBrand();
  const logoVersions = await brandService.listLogoVersions();

  return (
    <div>
      <h1 className={headingClass}>Brand settings</h1>
      <p className="mt-2 text-sm text-medium-grey">
        One logo upload updates the header, footer, login and admin
        everywhere. The last {brandService.LOGO_VERSIONS_KEPT} logo
        versions are kept for rollback. Every change is audit-logged.
      </p>

      {notice ? <SavedNotice text={notice} className="mt-6" /> : null}
      {error ? (
        <p className={`${formErrorClass} mt-6`} role="alert">
          {error}
        </p>
      ) : null}

      <section className={`${cardClass} mt-8`} aria-label="Logo">
        <h2 className="text-lg font-semibold text-black">Logo</h2>
        <div className="mt-4 border border-charcoal/20 bg-light-grey p-4">
          <BrandLogo logoSrc={brand.logoSrc} tone="dark" className="h-12" />
          <p className="mt-2 text-xs text-medium-grey">
            Current logo: {brand.logoSrc}
          </p>
        </div>

        <form
          action={uploadLogoAction}
          encType="multipart/form-data"
          className="mt-5 flex flex-col gap-3"
        >
          <div>
            <label htmlFor="logo-file" className={labelClass}>
              Upload a new logo (PNG, JPEG, WebP or SVG, max 2 MB)
            </label>
            <input
              id="logo-file"
              name="logo"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              required
              className={inputClass}
            />
          </div>
          <div>
            <button type="submit" className={buttonClass}>
              Upload logo
            </button>
          </div>
        </form>

        {logoVersions.length > 0 ? (
          <div className="mt-6">
            <h3 className="text-sm font-medium text-black">Versions</h3>
            <ul className="mt-2 divide-y divide-charcoal/10 border border-charcoal/20">
              {logoVersions.map((asset) => (
                <li
                  key={asset.id}
                  className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 text-sm"
                >
                  <span>
                    Version {asset.version} · {asset.storageKey}{" "}
                    <span className="text-medium-grey">
                      ({formatDateTime(asset.createdAt)})
                    </span>
                  </span>
                  {asset.isActive ? (
                    <span className="text-xs font-medium tracking-wide text-black uppercase">
                      Active
                    </span>
                  ) : (
                    <form action={rollbackLogoAction}>
                      <input
                        type="hidden"
                        name="version"
                        value={asset.version}
                      />
                      <button type="submit" className={secondaryButtonClass}>
                        Roll back to this version
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-5 text-sm text-medium-grey">
            No uploaded logo versions yet. When a database is connected,
            uploaded versions will be listed here for rollback.
          </p>
        )}
      </section>

      <section className={`${cardClass} mt-8`} aria-label="Home page banner">
        <h2 className="text-lg font-semibold text-black">Home page banner</h2>
        <p className="mt-2 text-sm text-medium-grey">
          The big banner at the top of the home page: the paragraph
          under the heading, and the photograph beside it. Change
          either one here and the home page updates. Clearing the text
          box brings the original words back, and removing the picture
          brings the original photograph back.
        </p>
        <form action={saveHeroTextAction} className="mt-4 flex flex-col gap-3">
          <div>
            <label htmlFor="brand-hero-text" className={labelClass}>
              Banner paragraph
            </label>
            <textarea
              id="brand-hero-text"
              name="heroText"
              rows={3}
              maxLength={400}
              defaultValue={brand.heroText}
              className={inputClass}
            />
          </div>
          <div>
            <button type="submit" className={buttonClass}>
              Save banner text
            </button>
          </div>
        </form>
        <div className="mt-6 border-t border-charcoal/15 pt-5">
          <p className={labelClass}>Banner picture</p>
          {/* Plain img on purpose: the stored value may be a local
              path or a Cloudinary URL, and a preview must never fail. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={brand.heroImageUrl}
            alt="Current home page banner"
            className="mt-2 w-full max-w-md border border-charcoal/20 object-cover"
          />
          {brand.heroImageUrl !== brandService.DEFAULT_HERO_IMAGE_URL ? (
            <form action={deleteHeroImageAction} className="mt-3">
              <button type="submit" className={secondaryButtonClass}>
                Remove picture (back to the original)
              </button>
            </form>
          ) : null}
          <form
            action={uploadHeroImageAction}
            encType="multipart/form-data"
            className="mt-4 flex flex-col gap-3"
          >
            <div>
              <label htmlFor="brand-hero-image" className={labelClass}>
                {brand.heroImageUrl !== brandService.DEFAULT_HERO_IMAGE_URL
                  ? "Replace the banner picture"
                  : "Upload a banner picture"}
              </label>
              <input
                id="brand-hero-image"
                name="heroImage"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                required
                className={inputClass}
              />
              <p className="mt-1 text-xs text-medium-grey">
                PNG, JPEG or WebP, maximum 5 MB. A wide photograph
                suits the banner best.
              </p>
            </div>
            <div>
              <button type="submit" className={buttonClass}>
                Save banner picture
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className={`${cardClass} mt-8`} aria-label="Home page video">
        <h2 className="text-lg font-semibold text-black">Home page video</h2>
        <p className="mt-2 text-sm text-medium-grey">
          One video for the home page, shown under the main banner. It
          plays silently on a loop. With no video uploaded, the home
          page looks exactly as it does now; removing the video brings
          that view back. MP4, WebM or MOV.
        </p>
        {brand.homeVideoUrl ? (
          <div className="mt-4">
            <video
              src={brand.homeVideoUrl}
              controls
              playsInline
              preload="metadata"
              className="w-full max-w-md bg-black"
            />
            <form action={deleteHomeVideoAction} className="mt-3">
              <button type="submit" className={secondaryButtonClass}>
                Remove video
              </button>
            </form>
          </div>
        ) : (
          <p className="mt-3 text-sm text-medium-grey">No home video yet.</p>
        )}
        <HomeVideoUpload
          direct={isRemoteStorage()}
          hasVideo={Boolean(brand.homeVideoUrl)}
        />
      </section>

      <section className={`${cardClass} mt-8`} aria-label="Contact and phase">
        <h2 className="text-lg font-semibold text-black">
          Contact channels &amp; site phase
        </h2>
        <form
          action={updateBrandSettingsAction}
          className="mt-4 flex flex-col gap-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="brand-whatsapp" className={labelClass}>
                WhatsApp number (international, digits only)
              </label>
              <input
                id="brand-whatsapp"
                name="whatsappNumber"
                defaultValue={brand.whatsappNumber}
                className={inputClass}
                placeholder="923001896186"
              />
            </div>
            <div>
              <label htmlFor="brand-email" className={labelClass}>
                Contact email
              </label>
              <input
                id="brand-email"
                name="contactEmail"
                type="email"
                defaultValue={brand.email}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="brand-prefill" className={labelClass}>
                WhatsApp prefilled message
              </label>
              <input
                id="brand-prefill"
                name="whatsappPrefill"
                defaultValue={brand.whatsappPrefill}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="brand-instagram" className={labelClass}>
                Instagram URL
              </label>
              <input
                id="brand-instagram"
                name="instagramUrl"
                type="url"
                defaultValue={brand.instagramUrl}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="brand-facebook" className={labelClass}>
                Facebook URL
              </label>
              <input
                id="brand-facebook"
                name="facebookUrl"
                type="url"
                defaultValue={brand.facebookUrl}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="brand-phase" className={labelClass}>
                Site phase
              </label>
              <select
                id="brand-phase"
                name="phase"
                defaultValue={brand.phase}
                className={inputClass}
              >
                <option value="coming_soon">
                  Coming soon · Only the Coming Soon page is public
                </option>
                <option value="live">Live · The storefront is public</option>
              </select>
              <p className="mt-1 text-xs text-medium-grey">
                Switching to Live is the launch action (milestone M8).
              </p>
            </div>
          </div>
          <div>
            <button type="submit" className={buttonClass}>
              Save settings
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
