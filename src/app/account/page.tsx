import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import LogoutButton from "@/components/auth/LogoutButton";
import {
  ChevronRightIcon,
  LockIcon,
  MailIcon,
  PackageIcon,
  ShieldIcon,
} from "@/components/icons";
import { cardClass, noticeClass } from "@/components/forms";
import { resendVerificationAction } from "@/app/actions/auth";

export const metadata: Metadata = {
  title: "My account",
  description: "Your GADE account.",
};

export const dynamic = "force-dynamic";

/**
 * Customer account (M1, orders added M4, redesigned 2026-11-29).
 * A small dashboard: profile details in a card, then proper icon
 * action cards for orders and security instead of bare text links.
 * Staff and Super Admin are sent to /admin instead.
 */
export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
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
  const rows: Array<[string, string]> = [
    ["Name", user.name],
    ["Email", user.email],
    ["Mobile", user.mobile ?? "Not added yet"],
    [
      "Email verified",
      user.emailVerifiedAt
        ? "Verified"
        : "Not verified yet. Check your inbox for the verification link. You can still order; verification is optional.",
    ],
  ];
  const firstName = user.name.trim().split(/\s+/)[0] ?? "there";

  const actions = [
    {
      href: "/account/orders",
      Icon: PackageIcon,
      title: "My orders",
      text: "Track, cancel or return your orders",
    },
    {
      href: "/account/security",
      Icon: ShieldIcon,
      title: "Security and two factor",
      text: "Authenticator app codes for a safer sign in.",
    },
    {
      href: "/change-password",
      Icon: LockIcon,
      title: "Change password",
      text: "Keep your account secure",
    },
    {
      href: "/forgot-password",
      Icon: MailIcon,
      title: "Forgot password",
      text: "Get a reset link by email",
    },
  ];

  const initial = (user.name.trim()[0] ?? "G").toUpperCase();

  return (
    <div className="rise mx-auto w-full max-w-3xl py-2">
      <div className="flex items-center gap-4 bg-charcoal px-6 py-6 sm:gap-5 sm:px-8 sm:py-7">
        <span
          aria-hidden="true"
          className="flex h-13 w-13 shrink-0 items-center justify-center bg-white text-lg font-extrabold text-black sm:h-14 sm:w-14"
        >
          {initial}
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-[0.3em] text-light-grey uppercase">
            GADE · Account
          </p>
          <h1 className="mt-1 truncate text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Hello, {firstName}
          </h1>
          <p className="mt-0.5 truncate text-sm text-light-grey">{user.email}</p>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {actions.map(({ href, Icon, title, text }) => (
          <Link
            key={href}
            href={href}
            className="lift group flex items-center gap-4 border border-charcoal/15 bg-white p-5 hover:border-black"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center bg-light-grey text-black">
              <Icon className="h-5.5 w-5.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold tracking-wide text-black uppercase">
                {title}
              </span>
              <span className="mt-0.5 block text-xs leading-5 text-medium-grey">
                {text}
              </span>
            </span>
            <ChevronRightIcon className="h-4 w-4 shrink-0 text-medium-grey transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-black" />
          </Link>
        ))}
      </div>

      <div className={`${cardClass} mt-4`}>
        <h2 className="text-[11px] font-semibold tracking-[0.25em] text-black uppercase">
          Profile details
        </h2>
        <dl className="mt-4 flex flex-col divide-y divide-charcoal/10">
          {notice === "verification-resent" ? (
            <p className={`${noticeClass} mb-2`} role="status">
              Verification email sent again. Check your inbox for the
              newest link; older links stop working.
            </p>
          ) : null}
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
          {!user.emailVerifiedAt ? (
            <form action={resendVerificationAction} className="mt-2">
              <button
                type="submit"
                className="inline-flex items-center gap-2 border border-black px-4 py-2 text-xs font-semibold tracking-[0.14em] text-black uppercase transition-colors duration-200 hover:bg-black hover:text-white"
              >
                <MailIcon className="h-4 w-4" />
                Resend verification email
              </button>
            </form>
          ) : null}
        <div className="mt-6 border-t border-charcoal/10 pt-4">
          <LogoutButton />
        </div>
      </div>
    </div>
  );
}
