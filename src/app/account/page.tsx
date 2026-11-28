import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getBrand } from "@/server/services/brand";
import { getCurrentUser } from "@/server/auth/session";
import BrandLogo from "@/components/brand/BrandLogo";
import LogoutButton from "@/components/auth/LogoutButton";
import { cardClass, headingClass } from "@/components/forms";

export const metadata: Metadata = {
  title: "My account",
  description: "Your GADE account.",
};

export const dynamic = "force-dynamic";

/**
 * Customer account (M1, orders added M4). Shows the account basics; orders,
 * addresses and returns arrive with M4/M6. Staff and Super Admin are
 * sent to /admin instead.
 */
export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (user.mustChangePassword) {
    redirect("/change-password");
  }
  if (user.role !== "customer") {
    redirect("/admin");
  }
  const brand = await getBrand();

  const rows: Array<[string, string]> = [
    ["Name", user.name],
    ["Email", user.email],
    ["Mobile", user.mobile ?? "—"],
    [
      "Email verified",
      user.emailVerifiedAt
        ? "Verified"
        : "Not verified — check your inbox for the verification link. You can still order; verification is optional.",
    ],
  ];

  return (
    <div className="fade-in flex min-h-screen flex-col bg-light-grey text-charcoal">
      <header className="border-b border-charcoal/40">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:h-20 sm:px-10">
          <Link href="/" aria-label="GADE home">
            <BrandLogo logoSrc={brand.logoSrc} priority className="h-8 sm:h-10" />
          </Link>
          <LogoutButton />
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-12 sm:px-10">
        <div className={cardClass}>
          <h1 className={headingClass}>My account</h1>
          <dl className="mt-6 flex flex-col divide-y divide-charcoal/10">
            {rows.map(([label, value]) => (
              <div
                key={label}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:gap-6"
              >
                <dt className="w-36 shrink-0 text-sm font-medium text-black">
                  {label}
                </dt>
                <dd className="text-sm text-charcoal">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-sm">
            <Link href="/account/orders" className="font-medium text-black underline">
              My orders
            </Link>{" "}
            <span className="text-medium-grey">
              — track, cancel or return your orders.
            </span>
          </p>
          <p className="mt-4 text-sm">
            <Link href="/change-password" className="font-medium text-black underline">
              Change password
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
