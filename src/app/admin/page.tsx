import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { resolvePermissions } from "@/server/auth/permissions";
import * as catalog from "@/server/services/catalog";
import * as ordersService from "@/server/services/orders";
import * as reviewsService from "@/server/services/reviews";
import {
  formatOrderNumber,
  ORDER_STATUS_LABELS,
  type OrderStatusValue,
} from "@/lib/order-machine";
import { formatPKR } from "@/lib/money";
import {
  BagIcon,
  BanknoteIcon,
  ChevronRightIcon,
  ClipboardIcon,
  LayersIcon,
  PackageIcon,
  PlusIcon,
  SlidersIcon,
  StarIcon,
  TagIcon,
  TruckIcon,
  UsersIcon,
} from "@/components/icons";
import { cardClass, eyebrowClass, headingClass } from "@/components/forms";

export const metadata: Metadata = {
  title: "Admin",
  description: "GADE admin dashboard.",
};

export const dynamic = "force-dynamic";

/**
 * Admin dashboard (M1, rebuilt 2026-11-29). Live numbers first: orders,
 * revenue, products and low stock, computed from the same services the
 * storefront uses. Then recent orders, low stock warnings, and the
 * permission filtered section cards with icons.
 */
export default async function AdminDashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const permissions = resolvePermissions(user);

  const [allOrders, adminProducts, activeProducts, pendingReviews] =
    await Promise.all([
      permissions["orders.view"] ? ordersService.listOrdersAdmin({}) : [],
      permissions["catalog.manage"] ? catalog.listProductsAdmin() : [],
      catalog.listAllActiveProducts(),
      permissions["reviews.moderate"] ? reviewsService.countPendingReviews() : 0,
    ]);

  const revenuePaisa = allOrders
    .filter((order) => order.status !== "canceled" && order.status !== "refunded")
    .reduce((sum, order) => sum + order.totalPaisa, 0);
  const recentOrders = [...allOrders]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 5);
  const lowStock = activeProducts
    .flatMap((product) =>
      product.variants
        .filter((variant) => variant.isActive && variant.stock <= 3)
        .map((variant) => ({
          productName: product.name,
          productId: product.id,
          label: [variant.size, variant.colour].filter(Boolean).join(" · ") || variant.sku,
          stock: variant.stock,
        })),
    )
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 5);
  const lowStockCount = activeProducts.reduce(
    (count, product) =>
      count + product.variants.filter((v) => v.isActive && v.stock <= 3).length,
    0,
  );

  const stats = [
    {
      Icon: PackageIcon,
      label: "Orders",
      value: String(allOrders.length),
      show: permissions["orders.view"],
    },
    {
      Icon: BanknoteIcon,
      label: "Revenue",
      value: formatPKR(revenuePaisa),
      show: permissions["orders.view"],
    },
    {
      Icon: BagIcon,
      label: "Products",
      value: String(adminProducts.filter((p) => p.isActive).length),
      show: permissions["catalog.manage"],
    },
    {
      Icon: LayersIcon,
      label: "Low stock variants",
      value: String(lowStockCount),
      show: permissions["inventory.manage"],
    },
    {
      Icon: StarIcon,
      label: "Reviews to moderate",
      value: String(pendingReviews),
      show: permissions["reviews.moderate"],
    },
  ].filter((stat) => stat.show);

  const sections = [
    {
      Icon: PackageIcon,
      title: "Orders",
      description: "View and process orders, confirm COD, cancel and refund.",
      href: "/admin/orders",
      show: permissions["orders.view"],
    },
    {
      Icon: BagIcon,
      title: "Products",
      description: "Products, variants and pictures. Add a picture to every product here.",
      href: "/admin/products",
      show: permissions["catalog.manage"],
    },
    {
      Icon: TagIcon,
      title: "Categories",
      description: "Organise the catalog into categories shoppers browse by.",
      href: "/admin/categories",
      show: permissions["categories.manage"],
    },
    {
      Icon: LayersIcon,
      title: "Inventory",
      description: "Stock levels, adjustments, movement history and low stock alerts.",
      href: "/admin/inventory",
      show: permissions["inventory.manage"],
    },
    {
      Icon: TruckIcon,
      title: "Shipping and checkout",
      description: "Delivery zones and fees, COD fee, free delivery threshold and guest checkout.",
      href: "/admin/shipping",
      show: permissions["settings.manage"],
    },
    {
      Icon: SlidersIcon,
      title: "Brand settings",
      description: "Logo versions and rollback, WhatsApp, social links, contact email and the site phase switch.",
      href: "/admin/brand",
      show: permissions["brand.manage"],
    },
    {
      Icon: UsersIcon,
      title: "Staff",
      description: "Create staff accounts, set permission flags, suspend or reactivate accounts.",
      href: "/admin/staff",
      show: permissions["staff.manage"],
    },
    {
      Icon: ClipboardIcon,
      title: "Audit log",
      description: "Who changed what, when: brand, staff, permissions and settings.",
      href: "/admin/audit",
      show: user.role === "super_admin" && permissions["audit.view"],
    },
  ].filter((section) => section.show);

  return (
    <div>
      <p className={eyebrowClass}>GADE · Admin</p>
      <h1 className={`${headingClass} mt-2`}>Dashboard</h1>
      <p className="mt-2 text-sm text-medium-grey">
        Signed in as {user.name} ({user.email}) ·{" "}
        {user.role === "super_admin" ? "Super Admin" : "Staff"}.
      </p>

      {stats.length > 0 ? (
        <div className="mt-8 grid grid-cols-2 gap-4 xl:grid-cols-4">
          {stats.map(({ Icon, label, value }) => (
            <div
              key={label}
              className="lift border border-charcoal/15 bg-white p-5"
            >
              <span className="flex h-10 w-10 items-center justify-center bg-light-grey text-black">
                <Icon className="h-5 w-5" />
              </span>
              <p className="mt-4 text-2xl font-extrabold tracking-tight text-black sm:text-3xl">
                {value}
              </p>
              <p className="mt-1 text-[11px] font-semibold tracking-[0.18em] text-medium-grey uppercase">
                {label}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {permissions["orders.view"] ? (
          <section className={cardClass} aria-label="Recent orders">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-semibold tracking-[0.25em] text-black uppercase">
                Recent orders
              </h2>
              <Link
                href="/admin/orders"
                className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.12em] text-charcoal uppercase transition-colors duration-200 hover:text-black"
              >
                All orders
                <ChevronRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
            {recentOrders.length === 0 ? (
              <p className="mt-4 text-sm text-medium-grey">
                No orders yet. New orders will appear here as customers check out.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-charcoal/10">
                {recentOrders.map((order) => (
                  <li key={order.id}>
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="group flex items-center justify-between gap-3 py-3"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-black">
                          {formatOrderNumber(order.number)} · {order.customerName}
                        </span>
                        <span className="block text-xs text-medium-grey">
                          {order.createdAt.toLocaleDateString("en-PK", {
                            timeZone: "Asia/Karachi",
                          })}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-3">
                        <span className="border border-charcoal/25 px-2 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-charcoal uppercase">
                          {ORDER_STATUS_LABELS[order.status as OrderStatusValue]}
                        </span>
                        <span className="text-sm font-semibold text-black">
                          {formatPKR(order.totalPaisa)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}

        {permissions["inventory.manage"] ? (
          <section className={cardClass} aria-label="Low stock">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-semibold tracking-[0.25em] text-black uppercase">
                Low stock
              </h2>
              <Link
                href="/admin/inventory"
                className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.12em] text-charcoal uppercase transition-colors duration-200 hover:text-black"
              >
                Inventory
                <ChevronRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
            {lowStock.length === 0 ? (
              <p className="mt-4 text-sm text-medium-grey">
                Nothing is running low. Every variant has more than 3 in stock.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-charcoal/10">
                {lowStock.map((item) => (
                  <li key={`${item.productId}-${item.label}`}>
                    <Link
                      href="/admin/inventory"
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-black">
                          {item.productName}
                        </span>
                        <span className="block text-xs text-medium-grey">{item.label}</span>
                      </span>
                      <span
                        className={
                          item.stock === 0
                            ? "shrink-0 bg-black px-2 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-white uppercase"
                            : "shrink-0 border border-charcoal/25 px-2 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-charcoal uppercase"
                        }
                      >
                        {item.stock === 0 ? "Out of stock" : `${item.stock} left`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}
      </div>

      {sections.length === 0 ? (
        <p className={`${cardClass} mt-4 text-sm`}>
          Your account has no admin permissions yet. Ask the Super Admin to
          grant the permissions you need.
        </p>
      ) : (
        <>
          <h2 className="mt-10 text-[11px] font-semibold tracking-[0.25em] text-medium-grey uppercase">
            Manage
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {sections.map(({ Icon, title, description, href }) => (
              <Link
                key={href}
                href={href}
                className="lift group border border-charcoal/15 bg-white p-5 hover:border-black"
              >
                <span className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center bg-light-grey text-black">
                    <Icon className="h-5 w-5" />
                  </span>
                  <ChevronRightIcon className="h-4 w-4 text-medium-grey transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-black" />
                </span>
                <span className="mt-4 block text-base font-bold text-black">{title}</span>
                <span className="mt-1 block text-sm leading-6 text-medium-grey">
                  {description}
                </span>
              </Link>
            ))}
            {permissions["catalog.manage"] ? (
              <Link
                href="/admin/products/new"
                className="lift group flex flex-col items-start border border-dashed border-charcoal/35 bg-white p-5 hover:border-black"
              >
                <span className="flex h-10 w-10 items-center justify-center bg-black text-white">
                  <PlusIcon className="h-5 w-5" />
                </span>
                <span className="mt-4 block text-base font-bold text-black">New product</span>
                <span className="mt-1 block text-sm leading-6 text-medium-grey">
                  Add a product, its variants and its pictures.
                </span>
              </Link>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
