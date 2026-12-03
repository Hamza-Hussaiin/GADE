import { describe, expect, it } from "vitest";
import {
  DEFAULT_BRAND,
  DEFAULT_LOGO_SRC_LIGHT,
  resolveBrand,
} from "@/server/services/brand";
import {
  isBuiltInLogo,
  LEGACY_LOGO_SRC,
  LOGO_SRC_DARK,
  LOGO_SRC_LIGHT,
  resolveLogoSrc,
} from "@/lib/logo";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

describe("brand defaults (no database connected)", () => {
  it("starts in the coming_soon phase with the notify form off", () => {
    expect(DEFAULT_BRAND.phase).toBe("coming_soon");
    expect(DEFAULT_BRAND.notifyForm).toBe(false);
  });

  it("serves the uploaded logo asset and the client's real social URLs", () => {
    expect(DEFAULT_BRAND.logoSrc).toBe("/brand/gade-logo-wordmark-black.png");
    expect(DEFAULT_BRAND.instagramUrl).toContain("instagram.com/gade.pk");
    expect(DEFAULT_BRAND.facebookUrl).toContain("facebook.com/share/1DqVC3JTDL");
    expect(DEFAULT_BRAND.email).toBe("gade.official01@gmail.com");
  });

  it("chats to the client's WhatsApp number in international format", () => {
    // Client supplied 03001896186; wa.me needs the international form.
    expect(DEFAULT_BRAND.whatsappNumber).toBe("923001896186");
    expect(
      buildWhatsAppUrl(DEFAULT_BRAND.whatsappNumber, DEFAULT_BRAND.whatsappPrefill),
    ).toContain("https://wa.me/923001896186?text=");
  });
});

describe("resolveBrand", () => {
  it("merges stored settings over the defaults", () => {
    const brand = resolveBrand({
      phase: "live",
      whatsapp_number: "+92 300 1234567",
      instagram_url: "https://instagram.com/example",
      "coming_soon.notify_form": true,
    });
    expect(brand.phase).toBe("live");
    expect(brand.whatsappNumber).toBe("+92 300 1234567");
    expect(brand.instagramUrl).toBe("https://instagram.com/example");
    expect(brand.facebookUrl).toBe(DEFAULT_BRAND.facebookUrl);
    expect(brand.notifyForm).toBe(true);
  });

  it("ignores invalid phase values and non-string settings", () => {
    const brand = resolveBrand({ phase: "banana", whatsapp_number: 42 });
    expect(brand.phase).toBe("coming_soon");
    expect(brand.whatsappNumber).toBe(DEFAULT_BRAND.whatsappNumber);
  });

  it("hides a social icon when its stored URL is empty (FR-P1-5)", () => {
    const brand = resolveBrand({ instagram_url: "" });
    expect(brand.instagramUrl).toBe("");
  });
});

describe("resolveLogoSrc (transparent logo tones)", () => {
  it("maps the built-in default to the tone's transparent wordmark", () => {
    expect(resolveLogoSrc(DEFAULT_BRAND.logoSrc)).toBe(LOGO_SRC_DARK);
    expect(resolveLogoSrc(DEFAULT_BRAND.logoSrc, "dark")).toBe(LOGO_SRC_DARK);
    expect(resolveLogoSrc(DEFAULT_BRAND.logoSrc, "light")).toBe(LOGO_SRC_LIGHT);
    expect(DEFAULT_LOGO_SRC_LIGHT).toBe(LOGO_SRC_LIGHT);
  });

  it("maps the light cutting back to the dark cutting on light surfaces", () => {
    expect(resolveLogoSrc(LOGO_SRC_LIGHT, "dark")).toBe(LOGO_SRC_DARK);
    expect(resolveLogoSrc(LOGO_SRC_DARK, "light")).toBe(LOGO_SRC_LIGHT);
  });

  it("upgrades the legacy black-box JPEG a stored setting may still hold", () => {
    expect(resolveLogoSrc(LEGACY_LOGO_SRC)).toBe(LOGO_SRC_DARK);
    expect(resolveLogoSrc(LEGACY_LOGO_SRC, "light")).toBe(LOGO_SRC_LIGHT);
  });

  it("renders an admin-uploaded custom logo as-is for every tone", () => {
    expect(resolveLogoSrc("/brand/logo-v3.png")).toBe("/brand/logo-v3.png");
    expect(resolveLogoSrc("/brand/logo-v3.png", "light")).toBe(
      "/brand/logo-v3.png",
    );
    expect(isBuiltInLogo("/brand/logo-v3.png")).toBe(false);
    expect(isBuiltInLogo(LEGACY_LOGO_SRC)).toBe(true);
  });
});

describe("buildWhatsAppUrl (FR-P1-2)", () => {
  it("builds a wa.me link with the prefilled message", () => {
    expect(buildWhatsAppUrl("+92 300 1234567", "Hello GADE")).toBe(
      "https://wa.me/923001234567?text=Hello%20GADE",
    );
  });

  it("omits the text parameter when the prefill is empty", () => {
    expect(buildWhatsAppUrl("923001234567", "  ")).toBe(
      "https://wa.me/923001234567",
    );
  });
});

describe("resolveBrand home video", () => {
  it("defaults to no home video", () => {
    expect(resolveBrand({}).homeVideoUrl).toBe("");
  });

  it("reads the stored home video URL", () => {
    const brand = resolveBrand({
      home_video_url: "https://res.cloudinary.com/demo/video/upload/home.mp4",
    });
    expect(brand.homeVideoUrl).toContain("home.mp4");
  });

  it("an empty stored value means the video was removed", () => {
    expect(resolveBrand({ home_video_url: "" }).homeVideoUrl).toBe("");
  });
});

describe("resolveBrand home hero", () => {
  it("defaults to the original paragraph and photograph", () => {
    const brand = resolveBrand({});
    expect(brand.heroText).toContain("Quality you'd expect.");
    expect(brand.heroImageUrl).toBe("/brand/home-hero.webp");
  });

  it("reads the stored hero text and picture", () => {
    const brand = resolveBrand({
      home_hero_text: "New season, new words.",
      home_hero_image_url: "/brand/home-hero-123.webp",
    });
    expect(brand.heroText).toBe("New season, new words.");
    expect(brand.heroImageUrl).toBe("/brand/home-hero-123.webp");
  });

  it("an empty stored value restores the originals", () => {
    const brand = resolveBrand({ home_hero_text: "", home_hero_image_url: "" });
    expect(brand.heroText).toContain("Quality you'd expect.");
    expect(brand.heroImageUrl).toBe("/brand/home-hero.webp");
  });
});
