import type { Metadata } from "next";
import { NO_INDEX_ROBOTS } from "@/lib/seo";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getBrand } from "@/server/services/brand";
import { getCurrentUser } from "@/server/auth/session";
import { postLoginPath } from "@/lib/post-login";
import BrandLogo from "@/components/brand/BrandLogo";
import LoginForm from "@/components/auth/LoginForm";
import { cardClass, headingClass, noticeClass } from "@/components/forms";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your GADE account.",
  robots: NO_INDEX_ROBOTS,
};

export const dynamic = "force-dynamic";

/**
 * Sign-in (M1, FR-AUTH-4). Staff and Super Admin can sign in while the
 * site is in the coming_soon phase; customers sign in here too (they
 * land on /account). Already-signed-in users are sent on to their
 * landing page.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) {
    redirect(postLoginPath(user));
  }
  const brand = await getBrand();
  const { notice } = await searchParams;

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
          <h1 className={headingClass}>Sign in</h1>
          <p className="mt-2 mb-6 text-sm text-medium-grey">
            Welcome back to GADE.
          </p>
          {notice === "verification-sent" ? (
            <p className={`${noticeClass} mb-6`} role="status">
              Account created. We sent a verification link to your email.
              you can sign in right away; verifying your email is optional
              and never blocks ordering.
            </p>
          ) : null}
          {notice === "password-reset" ? (
            <p className={`${noticeClass} mb-6`} role="status">
              Password reset complete. Sign in with your new password.
            </p>
          ) : null}
          {notice === "password-changed" ? (
            <p className={`${noticeClass} mb-6`} role="status">
              Password changed. Sign in with your new password.
            </p>
          ) : null}
          <LoginForm />
          <p className="mt-6 text-sm text-charcoal">
            New to GADE?{" "}
            <Link href="/signup" className="font-semibold text-black transition-opacity duration-200 hover:opacity-70">
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
