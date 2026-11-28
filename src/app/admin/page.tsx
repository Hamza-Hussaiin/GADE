import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { resolvePermissions } from "@/server/auth/permissions";
import { cardClass, headingClass } from "@/components/forms";

export const metadata: Metadata = {
  title: "Admin",
  description: "GADE admin dashboard.",
};

export const dynamic = "force-dynamic";

/**
 * Admin dashboard (M1). Links are shown per the user's effective
 * permissions; sections belonging to later milestones are labelled with
 * the milestone that delivers them instead of linking nowhere.
 */
export default async function AdminDashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const permissions = resolvePermissions(user);

  const sections: Array<{
    title: string;
    description: string;
    href?: string;
    milestone?: string;
    show: boolean;
  }> = [
    {
      title: "Brand settings",
      description:
        "Logo versions and rollback, WhatsApp, social links, contact email and the site phase switch.",
      href: "/admin/brand",
      show: permissions["brand.manage"],
    },
    {
      title: "Staff",
      description:
        "Create staff accounts, set permission flags, suspend or reactivate accounts.",
      href: "/admin/staff",
      show: permissions["staff.manage"],
    },
    {
      title: "Audit log",
      description: "Who changed what, when: brand, staff, permissions and settings.",
      href: "/admin/audit",
      show: user.role === "super_admin" && permissions["audit.view"],
    },
    {
      title: "Catalog",
      description: "Categories, products, variants and inventory.",
      href: "/admin/products",
      show: permissions["catalog.manage"] || permissions["categories.manage"],
    },
    {
      title: "Inventory",
      description: "Stock levels, adjustments, movement history and low-stock alerts.",
      href: "/admin/inventory",
      show: permissions["inventory.manage"],
    },
    {
      title: "Orders",
      description: "View and process orders, confirm COD, cancel and refund.",
      href: "/admin/orders",
      show: permissions["orders.view"],
    },
    {
      title: "Shipping & checkout",
      description: "Delivery zones and fees, COD fee, free-delivery threshold and guest checkout.",
      href: "/admin/shipping",
      show: permissions["settings.manage"],
    },
    {
      title: "Analytics",
      description: "Sales and store analytics. Super Admin only.",
      milestone: "M7",
      show: permissions["analytics.view"],
    },
  ];

  const visible = sections.filter((section) => section.show);

  return (
    <div>
      <h1 className={headingClass}>Dashboard</h1>
      <p className="mt-2 text-sm text-medium-grey">
        Signed in as {user.name} ({user.email}) ·{" "}
        {user.role === "super_admin" ? "Super Admin" : "Staff"}.
      </p>

      {visible.length === 0 ? (
        <p className={`${cardClass} mt-8 text-sm`}>
          Your account has no admin permissions yet. Ask the Super Admin
          to grant the permissions you need.
        </p>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {visible.map((section) => (
            <section key={section.title} className={cardClass}>
              <h2 className="text-lg font-semibold text-black">
                {section.title}
              </h2>
              <p className="mt-2 text-sm text-charcoal">
                {section.description}
              </p>
              {section.href ? (
                <Link
                  href={section.href}
                  className="mt-4 inline-block text-sm font-semibold text-black transition-opacity duration-200 hover:opacity-70"
                >
                  Open {section.title.toLowerCase()}
                </Link>
              ) : (
                <p className="mt-4 text-xs tracking-wide text-medium-grey uppercase">
                  Arrives with milestone {section.milestone}
                </p>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
