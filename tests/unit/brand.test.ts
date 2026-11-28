import { describe, expect, it } from "vitest";
import { DEFAULT_BRAND, resolveBrand } from "@/server/services/brand";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

describe("brand defaults (no database connected)", () => {
  it("starts in the coming_soon phase with the notify form off", () => {
    expect(DEFAULT_BRAND.phase).toBe("coming_soon");
    expect(DEFAULT_BRAND.notifyForm).toBe(false);
  });

  it("serves the uploaded logo asset and the client's real social URLs", () => {
    expect(DEFAULT_BRAND.logoSrc).toBe("/brand/gade-logo.jpg");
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
