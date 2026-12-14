import type { Metadata } from "next";
import { NO_INDEX_ROBOTS } from "@/lib/seo";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getBrand } from "@/server/services/brand";
import { getCurrentUser } from "@/server/auth/session";
import { postLoginPath } from "@/lib/post-login";
import BrandLogo from "@/components/brand/BrandLogo";
import SignupForm from "@/components/auth/SignupForm";
import { cardClass, headingClass } from "@/components/forms";

export const metadata: Metadata = {
  title: "Create account",
  description: "Create your GADE account.",
  robots: NO_INDEX_ROBOTS,
};

export const dynamic = "force-dynamic";

/**
 * Customer signup (M1, TRACK.md visitor flow step 6): name, email,
 * mobile and a password of at least 10 characters. A verification email
 * is sent on success; ordering is not blocked by an unverified email.
 */
export default async function SignupPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(postLoginPath(user));
  }
  const brand = await getBrand();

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
          <h1 className={headingClass}>Create account</h1>
          <p className="mt-2 mb-6 text-sm text-medium-grey">
            Join GADE · MORE FOR LESS.
          </p>
          <SignupForm />
          <p className="mt-6 text-sm text-charcoal">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-black transition-opacity duration-200 hover:opacity-70">
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
