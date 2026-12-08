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
import { mailer } from "@/server/mailer";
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

  // Rate limit (FR-AUTH-7, audit MAJ-07; hardened by the 2026-12-03
  // penetration test): the tight lock is on the email+IP PAIR (5
  // failures), so an attacker locks out their own network's access
  // to that account, never the account itself — previously five
  // wrong passwords from anywhere locked the victim out everywhere
  // for 15 minutes. Two backstops remain: the client IP across all
  // accounts (25) and the account across all IPs (50, far above any
  // honest use, only reachable by a distributed guessing attack).
  const email = parsed.data.email.toLowerCase();
  const ip = await getClientIp();
  const rateKey = `login:${email}`;
  const ipKey = `login-ip:${ip}`;
  const pairKey = `login-pair:${email}|${ip}`;
  const lockedMs = Math.max(
    await lockoutRemainingMs(pairKey),
    await lockoutRemainingMs(ipKey),
    await lockoutRemainingMs(rateKey),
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
    await recordSuccess(pairKey);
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
        await recordFailure(pairKey);
        await recordFailure(ipKey, 25);
        await recordFailure(rateKey, 50);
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
  // Same pair-key shape as login (penetration test 2026-12-03): the
  // tight lock binds the account to the attacker's network, so a
  // stolen password alone cannot lock the owner out of the second
  // factor step from somewhere else.
  const ip = await getClientIp();
  const rateKey = `login2fa:${userId}`;
  const ipKey = `login2fa-ip:${ip}`;
  const pairKey = `login2fa-pair:${userId}|${ip}`;
  if (
    (await lockoutRemainingMs(pairKey)) > 0 ||
    (await lockoutRemainingMs(ipKey)) > 0 ||
    (await lockoutRemainingMs(rateKey)) > 0
  ) {
    return { error: "Too many incorrect codes. Try again in a few minutes." };
  }
  const ok = await authService.verifySecondFactor(userId, code);
  if (!ok) {
    await recordFailure(pairKey);
    await recordFailure(ipKey, 25);
    await recordFailure(rateKey, 50);
    return { error: "That code did not match. Try again, or use a recovery code." };
  }
  await recordSuccess(rateKey);
  await recordSuccess(pairKey);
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

  let destination: string | null = null;
  try {
    const { user } = await authService.signupCustomer(parsed.data);
    // Owner request (2026-12-08): a successful signup signs the
    // customer in straight away, with the same session a manual login
    // creates, instead of sending them to the login page to type the
    // password they just chose. This supersedes the no-auto-login
    // half of FR-AUTH-3; the other half is unchanged (ordering is not
    // blocked by an unverified email). The service has already sent
    // the verification email, and the account page shows the "not
    // verified yet" state with a resend button, so verification
    // stays visible without blocking the customer.
    await createSession(user.id);
    destination = postLoginPath(user);
  } catch (error) {
    if (error instanceof AuthError && error.code === "EMAIL_TAKEN") {
      // Owner decision (2026-12-08): say so openly on the form. The
      // 2026-12-03 penetration test had replaced this message with a
      // disguised "success" landing so strangers could not probe
      // which emails are registered, but the disguise confused
      // genuine customers into trying to log in with a password the
      // account never had. The owner accepts the probing trade-off.
      // The account owner is still emailed a notice, and this path
      // still never creates a session: nobody may be signed into an
      // account they did not just create with its password.
      try {
        await mailer.sendAccountExistsNotice(parsed.data.email);
      } catch {
        // The notice is a courtesy; its failure changes nothing here.
      }
      return { error: error.message };
    } else if (error instanceof AuthError) {
      return { error: error.message };
    } else {
      throw error;
    }
  }
  if (destination) {
    redirect(destination);
  }
  return { error: "Something went wrong. Please try again." };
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

  // Guessing the current password was the one unlimited password
  // check left (penetration test 2026-12-03): a hijacked or shared
  // session could brute-force it at full speed. Same 5-in-15-minutes
  // lock as the other credential checks, keyed to the account.
  const changeKey = `changepw:${user.id}`;
  if ((await lockoutRemainingMs(changeKey)) > 0) {
    return {
      error: "Too many incorrect attempts. Try again in a few minutes.",
    };
  }

  try {
    await authService.changePassword(
      user.id,
      parsed.data.currentPassword,
      parsed.data.newPassword,
    );
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "INVALID_CREDENTIALS") {
        await recordFailure(changeKey);
      }
      return { error: error.message };
    }
    throw error;
  }
  await recordSuccess(changeKey);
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
  const email = parsed.data.email.toLowerCase();
  const ip = await getClientIp();
  const resetKey = `reset:${email}`;
  const resetIpKey = `reset-ip:${ip}`;
  const resetPairKey = `reset-pair:${email}|${ip}`;
  // Same pair-key shape as login (penetration test 2026-12-03): the
  // per-email key alone let anyone burn a victim's reset quota from
  // anywhere. The tight limit (5) now binds the email to the
  // requester's network; the email key survives only as a high
  // backstop (25) against flooding one inbox from many networks,
  // and the IP key (10) caps one network's total requests.
  if (
    (await lockoutRemainingMs(resetPairKey)) === 0 &&
    (await lockoutRemainingMs(resetIpKey)) === 0 &&
    (await lockoutRemainingMs(resetKey)) === 0
  ) {
    await recordFailure(resetPairKey);
    await recordFailure(resetIpKey, 10);
    await recordFailure(resetKey, 25);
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
