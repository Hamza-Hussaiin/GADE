import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getBrand } from "@/server/services/brand";
import { getCurrentUser } from "@/server/auth/session";
import { resolvePermissions } from "@/server/auth/permissions";
import BrandLogo from "@/components/brand/BrandLogo";
import LogoutButton from "@/components/auth/LogoutButton";

export const dynamic = "force-dynamic";

/**
 * Admin shell + guard (M1). Every /admin page passes through here:
 *
 * - no valid session (including sessions of suspended/deactivated
 *   users — session validation rejects those on every request) →
 *   /login;
 * - `mustChangePassword` → /change-password, before anything else;
 * - customers → /account (admin is staff/super_admin only).
 *
 * Individual pages add their own `requirePermission(...)` checks.
 * Navigation links are shown only for sections the user may open.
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

  const navItems: Array<{ href: string; label: string; show: boolean }> = [
    { href: "/admin", label: "Dashboard", show: true },
    { href: "/admin/brand", label: "Brand settings", show: permissions["brand.manage"] },
    { href: "/admin/categories", label: "Categories", show: permissions["categories.manage"] },
    { href: "/admin/products", label: "Products", show: permissions["catalog.manage"] },
    { href: "/admin/inventory", label: "Inventory", show: permissions["inventory.manage"] },
    { href: "/admin/orders", label: "Orders", show: permissions["orders.view"] },
    { href: "/admin/shipping", label: "Shipping & checkout", show: permissions["settings.manage"] },
    { href: "/admin/staff", label: "Staff", show: permissions["staff.manage"] },
    {
      href: "/admin/audit",
      label: "Audit log",
      // Audit log is Super Admin only (TRACK.md), never delegable.
      show: user.role === "super_admin" && permissions["audit.view"],
    },
  ];

  return (
    <div className="fade-in flex min-h-screen flex-col bg-light-grey text-charcoal">
      <header className="border-b border-charcoal/40 bg-white">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-5 py-4 sm:px-10">
          <div className="flex items-center justify-between">
            <Link href="/admin" aria-label="GADE admin home" className="flex items-center gap-3">
              <BrandLogo logoSrc={brand.logoSrc} priority className="h-8 sm:h-9" />
              <span className="border-l border-charcoal/30 pl-3 text-sm font-medium tracking-wide text-black uppercase">
                Admin
              </span>
            </Link>
            <div className="flex items-center gap-4">
              <span className="hidden text-sm text-medium-grey sm:block">
                {user.email}
              </span>
              <LogoutButton />
            </div>
          </div>
          <nav aria-label="Admin">
            <ul className="flex flex-wrap gap-x-5 gap-y-1">
              {navItems
                .filter((item) => item.show)
                .map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="text-sm text-charcoal underline-offset-4 hover:text-black hover:underline"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
            </ul>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-10">
        {children}
      </main>
    </div>
  );
}
