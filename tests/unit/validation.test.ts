import { describe, expect, it } from "vitest";
import {
  brandSettingsSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
  staffCreateSchema,
} from "@/server/auth/validation";

const validSignup = {
  name: "Ayesha Khan",
  email: "ayesha@example.com",
  mobile: "0300 1234567",
  password: "a-strong-password",
};

describe("signupSchema (TRACK.md visitor flow step 6)", () => {
  it("accepts a valid signup and normalises the mobile number", () => {
    const parsed = signupSchema.parse(validSignup);
    expect(parsed.mobile).toBe("03001234567");
    expect(parsed.email).toBe("ayesha@example.com");
  });

  it("accepts international-format mobile numbers", () => {
    expect(
      signupSchema.safeParse({ ...validSignup, mobile: "+92 300 1896186" })
        .success,
    ).toBe(true);
    expect(
      signupSchema.safeParse({ ...validSignup, mobile: "923001896186" })
        .success,
    ).toBe(true);
  });

  it("rejects passwords shorter than 10 characters", () => {
    expect(
      signupSchema.safeParse({ ...validSignup, password: "123456789" })
        .success,
    ).toBe(false);
    expect(
      signupSchema.safeParse({ ...validSignup, password: "1234567890" })
        .success,
    ).toBe(true);
  });

  it("rejects invalid email addresses", () => {
    expect(
      signupSchema.safeParse({ ...validSignup, email: "not-an-email" })
        .success,
    ).toBe(false);
    expect(
      signupSchema.safeParse({ ...validSignup, email: "missing@tld" })
        .success,
    ).toBe(false);
  });

  it("rejects invalid mobile numbers", () => {
    for (const mobile of ["12345", "02134567890", "04001234567", "0300123"]) {
      expect(
        signupSchema.safeParse({ ...validSignup, mobile }).success,
        `mobile ${mobile} should be rejected`,
      ).toBe(false);
    }
  });

  it("rejects a missing or one-letter name", () => {
    expect(signupSchema.safeParse({ ...validSignup, name: "" }).success).toBe(
      false,
    );
    expect(signupSchema.safeParse({ ...validSignup, name: "A" }).success).toBe(
      false,
    );
  });
});

describe("loginSchema", () => {
  it("accepts an email and any non-empty password", () => {
    expect(
      loginSchema.safeParse({ email: "a@b.com", password: "x" }).success,
    ).toBe(true);
  });

  it("rejects an empty password and a bad email", () => {
    expect(
      loginSchema.safeParse({ email: "a@b.com", password: "" }).success,
    ).toBe(false);
    expect(
      loginSchema.safeParse({ email: "nope", password: "x" }).success,
    ).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  const valid = {
    currentPassword: "old-password-1",
    newPassword: "new-password-2",
    confirmPassword: "new-password-2",
  };

  it("accepts a valid change", () => {
    expect(changePasswordSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects a mismatched confirmation", () => {
    expect(
      changePasswordSchema.safeParse({
        ...valid,
        confirmPassword: "new-password-3",
      }).success,
    ).toBe(false);
  });

  it("rejects reusing the current password and short new passwords", () => {
    expect(
      changePasswordSchema.safeParse({
        ...valid,
        newPassword: "old-password-1",
        confirmPassword: "old-password-1",
      }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        ...valid,
        newPassword: "short",
        confirmPassword: "short",
      }).success,
    ).toBe(false);
  });
});

describe("staffCreateSchema", () => {
  it("accepts a valid staff account with permission flags", () => {
    expect(
      staffCreateSchema.safeParse({
        name: "Store Staff",
        email: "staff@gade.example",
        password: "initial-pass-1",
        permissions: { "orders.view": true, "orders.refund": false },
      }).success,
    ).toBe(true);
  });

  it("rejects a short initial password", () => {
    expect(
      staffCreateSchema.safeParse({
        name: "Store Staff",
        email: "staff@gade.example",
        password: "short",
      }).success,
    ).toBe(false);
  });
});

describe("brandSettingsSchema (P1.3 Brand Settings form)", () => {
  const valid = {
    whatsappNumber: "923001896186",
    whatsappPrefill: "Hello GADE",
    instagramUrl: "https://www.instagram.com/gade.pk",
    facebookUrl: "https://www.facebook.com/share/1DqVC3JTDL/",
    contactEmail: "gade.official01@gmail.com",
    phase: "coming_soon",
  };

  it("accepts the client's real settings", () => {
    const parsed = brandSettingsSchema.parse(valid);
    expect(parsed.phase).toBe("coming_soon");
    expect(parsed.whatsappNumber).toBe("923001896186");
  });

  it("strips punctuation from the WhatsApp number", () => {
    const parsed = brandSettingsSchema.parse({
      ...valid,
      whatsappNumber: "+92 300 1896186",
    });
    expect(parsed.whatsappNumber).toBe("923001896186");
  });

  it("allows empty social URLs and contact email (icons hide)", () => {
    expect(
      brandSettingsSchema.safeParse({
        ...valid,
        instagramUrl: "",
        facebookUrl: "",
        contactEmail: "",
      }).success,
    ).toBe(true);
  });

  it("rejects an invalid phase, URL, email and WhatsApp number", () => {
    expect(
      brandSettingsSchema.safeParse({ ...valid, phase: "banana" }).success,
    ).toBe(false);
    expect(
      brandSettingsSchema.safeParse({ ...valid, instagramUrl: "notaurl" })
        .success,
    ).toBe(false);
    expect(
      brandSettingsSchema.safeParse({ ...valid, contactEmail: "nope" })
        .success,
    ).toBe(false);
    expect(
      brandSettingsSchema.safeParse({ ...valid, whatsappNumber: "123" })
        .success,
    ).toBe(false);
  });

  it("accepts the live phase", () => {
    expect(
      brandSettingsSchema.safeParse({ ...valid, phase: "live" }).success,
    ).toBe(true);
  });
});

describe("forgot and reset password schemas", () => {
  it("forgot accepts a valid email only", () => {
    expect(forgotPasswordSchema.safeParse({ email: "a@b.com" }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: "nope" }).success).toBe(false);
  });

  it("reset needs 10+ characters and matching confirmation", () => {
    expect(
      resetPasswordSchema.safeParse({ newPassword: "short", confirmPassword: "short" }).success,
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        newPassword: "long-enough-1",
        confirmPassword: "long-enough-2",
      }).success,
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        newPassword: "long-enough-1",
        confirmPassword: "long-enough-1",
      }).success,
    ).toBe(true);
  });
});
