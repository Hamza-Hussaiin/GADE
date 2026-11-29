import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { getCurrentUser } from "@/server/auth/session";
import { otpauthUrl } from "@/server/auth/totp";
import { cardClass, headingClass } from "@/components/forms";
import TotpPanel from "./TotpPanel";

export const metadata: Metadata = {
  title: "Security · GADE",
  description: "Two factor authentication for your GADE account.",
};

export const dynamic = "force-dynamic";

/**
 * Account security (FR-AUTH-9, final slice): TOTP two factor
 * enrolment and management. Available to every signed in user;
 * recommended for staff and Super Admin accounts.
 */
export default async function AccountSecurityPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/account/security");
  }

  // If enrolment was started earlier, re-render its QR so the setup can
  // be finished after a reload.
  const pendingSecret = user.totpEnabled ? null : user.totpSecret;
  const initialQrSvg = pendingSecret
    ? await QRCode.toString(otpauthUrl(pendingSecret, user.email), {
        type: "svg",
        margin: 1,
        width: 208,
      })
    : null;

  return (
    <div className="rise mx-auto w-full max-w-3xl py-2">
      <p className="text-xs font-semibold tracking-[0.2em] text-medium-grey uppercase">
        <Link href="/account" className="transition-colors duration-200 hover:text-black">
          Account
        </Link>{" "}
        / Security
      </p>
      <h1 className={`${headingClass} mt-2`}>Security</h1>

      <section className={`${cardClass} mt-8`} aria-label="Two factor authentication">
        <h2 className="text-lg font-semibold text-black">
          Two factor authentication
        </h2>
        <div className="mt-3">
          <TotpPanel
            enabled={user.totpEnabled}
            pendingSecret={pendingSecret}
            initialQrSvg={initialQrSvg}
          />
        </div>
      </section>

      <section className={`${cardClass} mt-4`} aria-label="Password">
        <h2 className="text-lg font-semibold text-black">Password</h2>
        <p className="mt-2 text-sm leading-6 text-charcoal">
          Change your password from the password page. Changing it signs
          out your other sessions.
        </p>
        <Link
          href="/change-password"
          className="mt-3 inline-block text-sm font-semibold text-black transition-opacity duration-200 hover:opacity-70"
        >
          Change password
        </Link>
      </section>
    </div>
  );
}
