import type { Metadata } from "next";
import { NO_INDEX_ROBOTS } from "@/lib/seo";
import Link from "next/link";
import { getBrand } from "@/server/services/brand";
import BrandLogo from "@/components/brand/BrandLogo";
import ForgotPasswordForm from "@/components/auth/ForgotPasswordForm";
import { cardClass, headingClass, noticeClass } from "@/components/forms";

export const metadata: Metadata = {
  title: "Forgot password",
  description: "Reset your GADE password by email.",
  robots: NO_INDEX_ROBOTS,
};

export const dynamic = "force-dynamic";

/**
 * Forgot password (2026-11-29). One email field; submitting always
 * lands on the same confirmation state whether or not the account
 * exists, and a single use reset link (1 hour) is emailed when it
 * does. Reachable from the login form, the change password page and
 * the account dashboard.
 */
export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string }>;
}) {
  const brand = await getBrand();
  const { sent } = await searchParams;

  return (
    <div className="fade-in flex min-h-screen flex-col bg-light-grey text-charcoal">
      <header className="bg-black">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center px-5 sm:h-20 sm:px-10">
          <Link href="/" aria-label="GADE home">
            <BrandLogo logoSrc={brand.logoSrc} tone="light" priority className="h-8 sm:h-10" />
          </Link>
        </div>
      </header>

      <main className="rise mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div className={cardClass}>
          <h1 className={headingClass}>Forgot password</h1>
          <p className="mt-2 mb-6 text-sm text-medium-grey">
            Enter the email you signed up with and we will send you a
            link to choose a new password.
          </p>
          {sent === "1" ? (
            <p className={`${noticeClass} mb-6`} role="status">
              Check your email. If an account exists for that address, a
              reset link is on its way. The link works once and expires
              in 1 hour.
            </p>
          ) : null}
          <ForgotPasswordForm />
          <p className="mt-6 text-sm text-charcoal">
            Remembered it?{" "}
            <Link
              href="/login"
              className="font-semibold text-black transition-opacity duration-200 hover:opacity-70"
            >
              Back to sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
