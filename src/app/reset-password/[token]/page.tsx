import type { Metadata } from "next";
import { NO_INDEX_ROBOTS } from "@/lib/seo";
import Link from "next/link";
import { getBrand } from "@/server/services/brand";
import BrandLogo from "@/components/brand/BrandLogo";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";
import { cardClass, headingClass } from "@/components/forms";

export const metadata: Metadata = {
  title: "Reset password",
  description: "Choose a new GADE password.",
  robots: NO_INDEX_ROBOTS,
};

export const dynamic = "force-dynamic";

/**
 * Reset password landing (2026-11-29): the emailed link lands here
 * with its single use token. The form posts the token back with the
 * new password; validity is decided server side when it is consumed,
 * so an expired link gets a clear error and a path to request a new
 * one.
 */
export default async function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const brand = await getBrand();
  const { token } = await params;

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
          <h1 className={headingClass}>Reset password</h1>
          <p className="mt-2 mb-6 text-sm text-medium-grey">
            Choose a new password for your GADE account. Everywhere you
            are signed in will be signed out.
          </p>
          <ResetPasswordForm token={token} />
          <p className="mt-6 text-sm text-charcoal">
            Link not working?{" "}
            <Link
              href="/forgot-password"
              className="font-semibold text-black transition-opacity duration-200 hover:opacity-70"
            >
              Request a new one
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
