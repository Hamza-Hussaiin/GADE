"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BagIcon,
  ChartIcon,
  ClipboardIcon,
  FileIcon,
  GridIcon,
  LayersIcon,
  PackageIcon,
  SlidersIcon,
  StarIcon,
  TagIcon,
  TruckIcon,
  UserIcon,
  UsersIcon,
} from "@/components/icons";

export type AdminNavIcon =
  | "dashboard"
  | "brand"
  | "categories"
  | "products"
  | "inventory"
  | "orders"
  | "shipping"
  | "staff"
  | "customers"
  | "audit"
  | "reviews"
  | "pages"
  | "analytics";

const ICONS: Record<AdminNavIcon, typeof GridIcon> = {
  dashboard: GridIcon,
  brand: SlidersIcon,
  categories: TagIcon,
  products: BagIcon,
  inventory: LayersIcon,
  orders: PackageIcon,
  shipping: TruckIcon,
  staff: UsersIcon,
  customers: UserIcon,
  audit: ClipboardIcon,
  reviews: StarIcon,
  pages: FileIcon,
  analytics: ChartIcon,
};

/**
 * Admin sidebar navigation (2026-11-29 admin redesign). Client
 * component so the current section can highlight itself. Vertical in
 * the black sidebar on desktop; a horizontal scroll row under the
 * top bar on mobile.
 */
export default function AdminNav({
  items,
}: {
  items: Array<{ href: string; label: string; icon: AdminNavIcon }>;
}) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/admin"
      ? pathname === "/admin"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav aria-label="Admin">
      <ul className="scrollbar-dark flex gap-1 overflow-x-auto px-3 py-3 lg:flex-col lg:overflow-visible lg:px-3 lg:py-4">
        {items.map((item) => {
          const Icon = ICONS[item.icon];
          const active = isActive(item.href);
          return (
            <li key={item.href} className="shrink-0 lg:shrink">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={
                  active
                    ? "flex items-center gap-3 bg-white px-3.5 py-2.5 text-[13px] font-semibold tracking-wide whitespace-nowrap text-black uppercase transition-colors duration-200"
                    : "flex items-center gap-3 px-3.5 py-2.5 text-[13px] font-medium tracking-wide whitespace-nowrap text-light-grey uppercase transition-colors duration-200 hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:text-white"
                }
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
