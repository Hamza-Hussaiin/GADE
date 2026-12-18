import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NO_INDEX_ROBOTS } from "@/lib/seo";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getBrand } from "@/server/services/brand";
import { getCurrentUser } from "@/server/auth/session";
import { resolvePermissions } from "@/server/auth/permissions";
import BrandLogo from "@/components/brand/BrandLogo";
import LogoutButton from "@/components/auth/LogoutButton";
import AdminNav, { type AdminNavIcon } from "@/components/admin/AdminNav";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin",
  robots: NO_INDEX_ROBOTS,
};

/**
 * Admin shell + guard (M1, redesigned 2026-11-29). Every /admin page
 * passes through here:
 *
 * - no valid session → /login;
 * - `mustChangePassword` → /change-password, before anything else;
 * - customers → /account (admin is staff/super_admin only).
 *
 * Individual pages add their own `requirePermission(...)` checks.
 * Navigation shows only sections the user may open, in a black
 * sidebar with icons and active highlighting (a horizontal scroll
 * row on mobile). Page content animates in with the `rise` utility.
 */
export default async function AdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (user.mustChangePassword) {
    redirect("/change-password");
  }
  if (user.role === "customer") {
    redirect("/account");
  }

  const brand = await getBrand();
  const permissions = resolvePermissions(user);

  const navItems: Array<{
    href: string;
    label: string;
    icon: AdminNavIcon;
    show: boolean;
  }> = [
    { href: "/admin", label: "Dashboard", icon: "dashboard", show: true },
    { href: "/admin/orders", label: "Orders", icon: "orders", show: permissions["orders.view"] },
    { href: "/admin/products", label: "Products", icon: "products", show: permissions["catalog.manage"] },
    { href: "/admin/categories", label: "Categories", icon: "categories", show: permissions["categories.manage"] },
    { href: "/admin/inventory", label: "Inventory", icon: "inventory", show: permissions["inventory.manage"] },
    { href: "/admin/shipping", label: "Shipping", icon: "shipping", show: permissions["settings.manage"] },
    { href: "/admin/reviews", label: "Reviews", icon: "reviews", show: permissions["reviews.moderate"] },
    { href: "/admin/pages", label: "Pages", icon: "pages", show: user.role === "super_admin" },
    { href: "/admin/analytics", label: "Analytics", icon: "analytics", show: user.role === "super_admin" && permissions["analytics.view"] },
    { href: "/admin/brand", label: "Brand settings", icon: "brand", show: permissions["brand.manage"] },
    { href: "/admin/staff", label: "Staff", icon: "staff", show: permissions["staff.manage"] },
    { href: "/admin/customers", label: "Customers", icon: "customers", show: permissions["staff.manage"] },
    {
      href: "/admin/audit",
      label: "Audit log",
      icon: "audit",
      // Audit log is Super Admin only (TRACK.md), never delegable.
      show: user.role === "super_admin" && permissions["audit.view"],
    },
  ];
  const visibleNav = navItems
    .filter((item) => item.show)
    .map(({ href, label, icon }) => ({ href, label, icon }));

  return (
    <div className="fade-in min-h-screen bg-light-grey text-charcoal lg:grid lg:grid-cols-[248px_1fr]">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-black focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <aside className="bg-black text-white print:hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-1 lg:pb-3">
          <Link href="/admin" aria-label="GADE admin home" className="flex min-w-0 items-center gap-3">
            <BrandLogo logoSrc={brand.logoSrc} tone="light" priority className="h-6 sm:h-7" />
            <span className="border-l border-white/25 pl-3 text-[11px] font-semibold tracking-[0.25em] whitespace-nowrap text-light-grey uppercase">
              Admin
            </span>
          </Link>
          <div className="shrink-0 lg:hidden">
            <LogoutButton compact />
          </div>
        </div>
        <p className="hidden truncate px-5 pb-1 text-xs text-light-grey lg:block">
          {user.name} · {user.role === "super_admin" ? "Super Admin" : "Staff"}
        </p>
        <div className="scrollbar-dark lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          <AdminNav items={visibleNav} />
        </div>
        <div className="hidden border-t border-white/15 px-5 py-4 lg:block">
          <p className="mb-3 truncate text-xs text-light-grey">{user.email}</p>
          <LogoutButton />
        </div>
      </aside>

      <main id="content" className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-5 py-8 sm:px-10">
        <div className="rise">{children}</div>
      </main>
    </div>
  );
}
