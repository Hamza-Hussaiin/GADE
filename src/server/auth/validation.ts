import { z } from "zod";
import { isSitePhase } from "@/lib/site";

/**
 * Auth and admin form validation (M1). All schemas are pure Zod — the
 * same schemas validate in Server Actions and are unit-tested directly.
 *
 * Password policy (TRACK.md visitor flow step 6): at least 10
 * characters. Mobile: Pakistani mobile numbers, accepted as
 * 03XX-XXXXXXX, 92… or +92… (spaces/dashes ignored).
 */

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters.");

export const emailSchema = z.email("Enter a valid email address.");

export const mobileSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s-]/g, ""))
  .refine(
    (value) => /^(\+92|92|0)3\d{9}$/.test(value),
    "Enter a valid mobile number (for example 0300 1234567).",
  );

const nameSchema = z
  .string()
  .trim()
  .min(2, "Enter your full name.")
  .max(80, "Name is too long.");

/** Customer signup (TRACK.md visitor flow step 6). */
export const signupSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  mobile: mobileSchema,
  password: passwordSchema,
});
export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "New passwords do not match.",
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    path: ["newPassword"],
    message: "New password must be different from the current password.",
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

/** Staff account creation by the Super Admin (TRACK.md staff flow 1). */
export const staffCreateSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  /** Initial password; the staff member must change it on first login. */
  password: passwordSchema,
  permissions: z.record(z.string(), z.boolean()).optional(),
});
export type StaffCreateInput = z.infer<typeof staffCreateSchema>;

const optionalUrlSchema = z
  .string()
  .trim()
  .refine(
    (value) => {
      if (value === "") return true;
      if (!URL.canParse(value)) return false;
      // Scheme allow-list (penetration test 2026-12-03): these URLs
      // are rendered verbatim into public <a href> links, and
      // URL.canParse alone also accepts javascript: and data: URLs,
      // which would turn a stored brand link into a click-triggered
      // script. Only web links are legitimate here.
      const protocol = new URL(value).protocol;
      return protocol === "https:" || protocol === "http:";
    },
    "Enter a valid URL, or leave it empty.",
  );

const optionalEmailSchema = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || emailSchema.safeParse(value).success,
    "Enter a valid email address, or leave it empty.",
  );

/** WhatsApp numbers are stored as digits only (international format). */
const whatsappNumberSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/\D/g, ""))
  .refine(
    (value) => value === "" || (value.length >= 7 && value.length <= 15),
    "Enter a valid WhatsApp number in international format.",
  );

/** Brand Settings admin form (P1.3, delivered with M1). */
export const brandSettingsSchema = z.object({
  whatsappNumber: whatsappNumberSchema,
  whatsappPrefill: z
    .string()
    .trim()
    .max(300, "Prefilled message is too long."),
  instagramUrl: optionalUrlSchema,
  facebookUrl: optionalUrlSchema,
  contactEmail: optionalEmailSchema,
  phase: z
    .string()
    .refine(isSitePhase, "Invalid site phase.")
    .transform((value) => value as "coming_soon" | "live"),
});
export type BrandSettingsInput = z.infer<typeof brandSettingsSchema>;

/** First human-readable issue from a failed parse, for form errors. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Invalid input.";
}

/** Forgot password: just the account email. */
export const forgotPasswordSchema = z.object({
  email: emailSchema,
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

/** Reset password from an emailed link: new password + confirmation. */
export const resetPasswordSchema = z
  .object({
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "New passwords do not match.",
  });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
