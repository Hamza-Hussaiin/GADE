"use server";

import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { requireUser } from "@/server/auth/session";
import { AuthError } from "@/server/auth/permissions";
import {
  lockoutRemainingMs,
  recordFailure,
  recordSuccess,
} from "@/server/auth/rate-limit";
import * as authService from "@/server/services/auth";

export interface TotpActionResult {
  ok: boolean;
  error?: string;
  secret?: string;
  otpauthUrl?: string;
  qrSvg?: string;
  codes?: string[];
}

function fail(error: unknown, fallback: string): TotpActionResult {
  return {
    ok: false,
    error: error instanceof AuthError ? error.message : fallback,
  };
}

/** Start (or restart) TOTP enrolment; returns the secret to enroll. */
export async function startTotpAction(): Promise<TotpActionResult> {
  try {
    const user = await requireUser();
    const { secret, otpauthUrl } = await authService.startTotpEnrolment(user.id);
    // QR for the authenticator app, rendered server-side as an SVG
    // string (audit action plan: enrolment QR). The manual key below it
    // stays as the fallback for apps that cannot scan.
    const qrSvg = await QRCode.toString(otpauthUrl, {
      type: "svg",
      margin: 1,
      width: 208,
    });
    revalidatePath("/account/security");
    return { ok: true, secret, otpauthUrl, qrSvg };
  } catch (error) {
    return fail(error, "Could not start two-factor setup.");
  }
}

/** Confirm enrolment with an app code; returns recovery codes once. */
export async function confirmTotpAction(code: string): Promise<TotpActionResult> {
  let userId: string | null = null;
  try {
    const user = await requireUser();
    userId = user.id;
    // Code guessing limits (penetration test 2026-12-03): enrolment
    // confirmation and disable accepted unlimited 6-digit guesses.
    // Both now share the standard 5-in-15-minutes account lock.
    const key = `totp-confirm:${user.id}`;
    if ((await lockoutRemainingMs(key)) > 0) {
      return {
        ok: false,
        error: "Too many incorrect codes. Try again in a few minutes.",
      };
    }
    const codes = await authService.confirmTotpEnrolment(user.id, code);
    await recordSuccess(key);
    revalidatePath("/account/security");
    return { ok: true, codes };
  } catch (error) {
    if (userId) await recordFailure(`totp-confirm:${userId}`);
    return fail(error, "Could not confirm the code.");
  }
}

/** Disable TOTP with password + a current second factor. */
export async function disableTotpAction(
  password: string,
  code: string,
): Promise<TotpActionResult> {
  let userId: string | null = null;
  try {
    const user = await requireUser();
    userId = user.id;
    const key = `totp-disable:${user.id}`;
    if ((await lockoutRemainingMs(key)) > 0) {
      return {
        ok: false,
        error: "Too many incorrect attempts. Try again in a few minutes.",
      };
    }
    await authService.disableTotp(user.id, password, code);
    await recordSuccess(key);
    revalidatePath("/account/security");
    return { ok: true };
  } catch (error) {
    if (userId) await recordFailure(`totp-disable:${userId}`);
    return fail(error, "Could not turn off two-factor authentication.");
  }
}
