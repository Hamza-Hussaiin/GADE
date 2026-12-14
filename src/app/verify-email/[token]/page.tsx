import type { Metadata } from "next";
import { NO_INDEX_ROBOTS } from "@/lib/seo";
import Link from "next/link";
import { getBrand } from "@/server/services/brand";
import * as authService from "@/server/services/auth";
import BrandLogo from "@/components/brand/BrandLogo";
import { buttonClass, cardClass, headingClass } from "@/components/forms";

export const metadata: Metadata = {
  title: "Verify email",
  description: "Verify your GADE email address.",
  robots: NO_INDEX_ROBOTS,
};

export const dynamic = "force-dynamic";

/**
 * Email verification landing (M1, FR-AUTH-1). The link in the
 * verification email points here; the token is consumed on arrival and
 * the result is shown. Expired or already-used links show the failure
 * message — ordering is never blocked by an unverified email, so there
 * is nothing to retry urgently.
 */
export default async function VerifyEmailPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const verified = await authService.verifyEmail(token);
  const brand = await getBrand();

  return (
    <div className="fade-in flex min-h-screen flex-col bg-light-grey text-charcoal">
      <header className="border-b border-charcoal/40">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center px-5 sm:h-20 sm:px-10">
          <Link href="/" aria-label="GADE home">
            <BrandLogo logoSrc={brand.logoSrc} tone="dark" priority className="h-8 sm:h-10" />
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div className={cardClass}>
          {verified ? (
            <>
              <h1 className={headingClass}>Email verified</h1>
              <p className="mt-3 mb-6 text-sm text-charcoal">
                Thank you. Your email address is now verified.
              </p>
            </>
          ) : (
            <>
              <h1 className={headingClass}>Link not valid</h1>
              <p className="mt-3 mb-6 text-sm text-charcoal">
                This verification link has expired or was already used.
                You can still sign in and order. Email verification is
                optional.
              </p>
            </>
          )}
          <Link href="/login" className={buttonClass}>
            Go to sign in
          </Link>
        </div>
      </main>
    </div>
  );
}
