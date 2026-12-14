import type { Metadata } from "next";
import { NO_INDEX_ROBOTS } from "@/lib/seo";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getBrand } from "@/server/services/brand";
import { getCurrentUser } from "@/server/auth/session";
import BrandLogo from "@/components/brand/BrandLogo";
import ChangePasswordForm from "@/components/auth/ChangePasswordForm";
import LogoutButton from "@/components/auth/LogoutButton";
import { cardClass, headingClass, noticeClass } from "@/components/forms";

export const metadata: Metadata = {
  title: "Change password",
  description: "Change your GADE account password.",
  robots: NO_INDEX_ROBOTS,
};

export const dynamic = "force-dynamic";

/**
 * Change password (M1, TRACK.md staff flow step 2). Requires a session.
 * Staff created by the Super Admin land here on first login
 * (`mustChangePassword`) and cannot continue until they change it —
 * the admin layout and account page redirect here while the flag is set.
 */
export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const brand = await getBrand();

  return (
    <div className="fade-in flex min-h-screen flex-col bg-light-grey text-charcoal">
      <header className="border-b border-charcoal/40">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-5 sm:h-20 sm:px-10">
          <Link href="/" aria-label="GADE home">
            <BrandLogo logoSrc={brand.logoSrc} tone="dark" priority className="h-8 sm:h-10" />
          </Link>
          <LogoutButton />
        </div>
      </header>

      <main className="rise mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div className={cardClass}>
          <h1 className={headingClass}>Change password</h1>
          {user.mustChangePassword ? (
            <p className={`${noticeClass} mt-4 mb-6`} role="status">
              Your account was created with a temporary password. Set a
              new password before continuing.
            </p>
          ) : (
            <p className="mt-2 mb-6 text-sm text-medium-grey">
              Choose a new password for {user.email}.
            </p>
          )}
          <div className="mt-6">
            <ChangePasswordForm />
          </div>
          <p className="mt-6 text-sm text-charcoal">
            Do not remember your current password?{" "}
            <Link
              href="/forgot-password"
              className="font-semibold text-black transition-opacity duration-200 hover:opacity-70"
            >
              Reset it by email
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
