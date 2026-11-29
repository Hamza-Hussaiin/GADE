"use server";

import { redirect } from "next/navigation";
import { AuthError } from "@/server/auth/permissions";
import { getCurrentUser } from "@/server/auth/session";
import {
  changePasswordSchema,
  firstIssue,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
} from "@/server/auth/validation";
import * as authService from "@/server/services/auth";
import { postLoginPath } from "@/lib/post-login";
import { createSession } from "@/server/auth/session";
import {
  getClientIp,
  lockoutRemainingMs,
  recordFailure,
  recordSuccess,
} from "@/server/auth/rate-limit";
import {
  clearTwoFactorChallenge,
  readTwoFactorChallenge,
  setTwoFactorChallenge,
} from "@/server/auth/two-factor-challenge";

/**
 * Auth Server Actions (M1). Forms post here; validation failures and
 * auth errors come back as `{ error }` state for the form to display,
 * successes redirect. The redirect target after login follows the
 * account: forced password change first, then staff/super_admin to
 * /admin, customers to /account.
 */

export interface AuthFormState {
  error?: string;
}

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function loginAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: formValue(formData, "email"),
    password: formValue(formData, "password"),
  });
  if (!parsed.success) {
    return { error: firstIssue(parsed.error) };
  }

  // Rate limit (FR-AUTH-7, audit MAJ-07): failures count against the
  // email AND the client IP, so an attacker locks out their own
  // network, not the victim's account.
  const rateKey = `login:${parsed.data.email.toLowerCase()}`;
  const ipKey = `login-ip:${await getClientIp()}`;
  const lockedMs = Math.max(
    await lockoutRemainingMs(rateKey),
    await lockoutRemainingMs(ipKey),
  );
  if (lockedMs > 0) {
    const minutes = Math.max(1, Math.ceil(lockedMs / 60000));
    return {
      error: `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
    };
  }

  let destination: string;
  try {
    const user = await authService.verifyCredentials(
      parsed.data.email,
      parsed.data.password,
    );
    await recordSuccess(rateKey);
    if (user.totpEnabled && user.totpSecret) {
      // Second factor first; no session exists until it checks out.
      await setTwoFactorChallenge(user.id);
      redirect("/login/verify");
    }
    await createSession(user.id);
    destination = postLoginPath(user);
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "INVALID_CREDENTIALS") {
        await recordFailure(rateKey);
        await recordFailure(ipKey, 25);
      }
      return { error: error.message };
    }
    throw error;
  }
  redirect(destination);
}

/**
 * Second factor step (FR-AUTH-9): exchanges the signed pending
 * challenge cookie for a real session when the TOTP or recovery
 * code verifies.
 */
export async function verifyTwoFactorAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const userId = await readTwoFactorChallenge();
  if (!userId) {
    return { error: "This sign in attempt expired. Start again from the login page." };
  }
  const code = formValue(formData, "code").trim();
  const rateKey = `login2fa:${userId}`;
  const ipKey = `login2fa-ip:${await getClientIp()}`;
  if (
    (await lockoutRemainingMs(rateKey)) > 0 ||
    (await lockoutRemainingMs(ipKey)) > 0
  ) {
    return { error: "Too many incorrect codes. Try again in a few minutes." };
  }
  const ok = await authService.verifySecondFactor(userId, code);
  if (!ok) {
    await recordFailure(rateKey);
    await recordFailure(ipKey, 25);
    return { error: "That code did not match. Try again, or use a recovery code." };
  }
  await recordSuccess(rateKey);
  await clearTwoFactorChallenge();
  await createSession(userId);
  const fresh = await authService.getUserById(userId);
  redirect(fresh ? postLoginPath(fresh) : "/account");
}

export async function signupAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = signupSchema.safeParse({
    name: formValue(formData, "name"),
    email: formValue(formData, "email"),
    mobile: formValue(formData, "mobile"),
    password: formValue(formData, "password"),
  });
  if (!parsed.success) {
    return { error: firstIssue(parsed.error) };
  }

  // Signup limiting (audit MAJ-07): attempts (not just failures) count
  // against the email and the client IP — account spam and verification
  // email abuse both ride on this endpoint.
  const signupEmailKey = `signup:${parsed.data.email.toLowerCase()}`;
  const signupIpKey = `signup-ip:${await getClientIp()}`;
  if (
    (await lockoutRemainingMs(signupEmailKey)) > 0 ||
    (await lockoutRemainingMs(signupIpKey)) > 0
  ) {
    return {
      error: "Too many signup attempts. Please try again in a few minutes.",
    };
  }
  await recordFailure(signupEmailKey, 5);
  await recordFailure(signupIpKey, 10);

  try {
    await authService.signupCustomer(parsed.data);
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: error.message };
    }
    throw error;
  }
  redirect("/login?notice=verification-sent");
}

export async function changePasswordAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const parsed = changePasswordSchema.safeParse({
    currentPassword: formValue(formData, "currentPassword"),
    newPassword: formValue(formData, "newPassword"),
    confirmPassword: formValue(formData, "confirmPassword"),
  });
  if (!parsed.success) {
    return { error: firstIssue(parsed.error) };
  }

  try {
    await authService.changePassword(
      user.id,
      parsed.data.currentPassword,
      parsed.data.newPassword,
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: error.message };
    }
    throw error;
  }
  redirect(user.role === "customer" ? "/account" : "/admin");
}

/**
 * Resend the verification email for the signed-in account (QA pass
 * 2026-11-29). Rate limited per account through the same limiter as
 * password resets; always lands back on the account page with the
 * same notice, whatever the account's state.
 */
export async function resendVerificationAction(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const resendKey = `verify-resend:${user.id}`;
  if ((await lockoutRemainingMs(resendKey)) === 0) {
    await recordFailure(resendKey);
    await authService.resendVerification(user.email);
  }
  redirect("/account?notice=verification-resent");
}

export async function logoutAction(): Promise<void> {
  await authService.logout();
  redirect("/login");
}

/**
 * Forgot password: always redirects to the same "check your email"
 * state, whether or not the account exists (no account probing).
 */
export async function forgotPasswordAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = forgotPasswordSchema.safeParse({
    email: formValue(formData, "email"),
  });
  if (!parsed.success) {
    return { error: firstIssue(parsed.error) };
  }
  const resetKey = `reset:${parsed.data.email.toLowerCase()}`;
  if ((await lockoutRemainingMs(resetKey)) === 0) {
    await recordFailure(resetKey);
    try {
      await authService.requestPasswordReset(parsed.data.email);
    } catch {
      // A mail failure must look identical to success from the outside.
    }
  }
  redirect("/forgot-password?sent=1");
}

/** Reset password from the emailed link (token rides a hidden field). */
export async function resetPasswordAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const token = formValue(formData, "token");
  const parsed = resetPasswordSchema.safeParse({
    newPassword: formValue(formData, "newPassword"),
    confirmPassword: formValue(formData, "confirmPassword"),
  });
  if (!parsed.success) {
    return { error: firstIssue(parsed.error) };
  }
  const done = await authService.resetPassword(token, parsed.data.newPassword);
  if (!done) {
    return {
      error:
        "That reset link is invalid or has expired. Request a new one from the forgot password page.",
    };
  }
  redirect("/login?notice=password-reset");
}
