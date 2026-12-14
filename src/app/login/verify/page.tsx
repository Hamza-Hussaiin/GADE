import type { Metadata } from "next";
import { NO_INDEX_ROBOTS } from "@/lib/seo";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getBrand } from "@/server/services/brand";
import { getCurrentUser } from "@/server/auth/session";
import { readTwoFactorChallenge } from "@/server/auth/two-factor-challenge";
import { postLoginPath } from "@/lib/post-login";
import BrandLogo from "@/components/brand/BrandLogo";
import TwoFactorForm from "@/components/auth/TwoFactorForm";
import { cardClass, headingClass } from "@/components/forms";

export const metadata: Metadata = {
  title: "Two factor verification",
  description: "Enter your GADE authentication code.",
  robots: NO_INDEX_ROBOTS,
};

export const dynamic = "force-dynamic";

/**
 * Two factor step of sign in (FR-AUTH-9, final slice). Reachable only
 * with the signed pending challenge cookie set by the password step;
 * without it, back to /login.
 */
export default async function TwoFactorPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(postLoginPath(user));
  }
  const pendingUserId = await readTwoFactorChallenge();
  if (!pendingUserId) {
    redirect("/login");
  }
  const brand = await getBrand();

  return (
    <div className="fade-in flex min-h-screen flex-col bg-light-grey text-charcoal">
      <header className="bg-black">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center px-5 sm:h-20 sm:px-10">
          <Link href="/" aria-label="GADE home">
            <BrandLogo logoSrc={brand.logoSrc} tone="light" priority className="h-8 sm:h-10" />
          </Link>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div className={`${cardClass} rise`}>
          <h1 className={headingClass}>Two factor check</h1>
          <p className="mt-2 mb-6 text-sm text-medium-grey">
            Your password checked out. One more step to keep the account safe.
          </p>
          <TwoFactorForm />
        </div>
      </main>
    </div>
  );
}
