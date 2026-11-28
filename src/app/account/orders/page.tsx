import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import * as orders from "@/server/services/orders";
import { formatOrderNumber, ORDER_STATUS_LABELS, type OrderStatusValue } from "@/lib/order-machine";
import { formatPKR } from "@/lib/money";
import {
  ArrowLeftIcon,
  ChevronRightIcon,
  PackageIcon,
} from "@/components/icons";
import { buttonClass, eyebrowClass } from "@/components/forms";

export const metadata: Metadata = { title: "My orders · GADE" };

/** Customer order history (M4, redesigned 2026-11-29): one card per
 * order with a status pill, instead of a plain bordered table. */
export default async function MyOrdersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account/orders");
  const list = await orders.listOrdersForUser(user.id);

  return (
    <div className="rise mx-auto w-full max-w-4xl py-2">
      <Link
        href="/account"
        className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.15em] text-charcoal uppercase transition-colors duration-200 hover:text-black"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Account
      </Link>
      <p className={`${eyebrowClass} mt-6`}>GADE · Orders</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-black sm:text-4xl">
        My orders
      </h1>

      {list.length === 0 ? (
        <div className="mt-8 flex flex-col items-center border border-charcoal/15 bg-white px-6 py-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center bg-light-grey text-black">
            <PackageIcon className="h-6 w-6" />
          </span>
          <p className="mt-4 text-sm font-semibold tracking-wide text-black uppercase">
            No orders yet
          </p>
          <p className="mt-1 max-w-sm text-sm leading-6 text-medium-grey">
            When you place an order it will appear here, with tracking,
            cancellations and returns.
          </p>
          <Link href="/shop" className={`${buttonClass} mt-6`}>
            Start shopping
          </Link>
        </div>
      ) : (
        <ul className="mt-8 flex flex-col gap-3">
          {list.map((order) => {
            const status = order.status as OrderStatusValue;
            return (
              <li key={order.id}>
                <Link
                  href={`/account/orders/${order.id}`}
                  className="lift group flex items-center gap-4 border border-charcoal/15 bg-white px-5 py-4 hover:border-black"
                >
                  <span className="hidden h-11 w-11 shrink-0 items-center justify-center bg-light-grey text-black sm:flex">
                    <PackageIcon className="h-5.5 w-5.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-black">
                      {formatOrderNumber(order.number)}
                    </span>
                    <span className="mt-0.5 block text-xs text-medium-grey">
                      {order.createdAt.toLocaleDateString("en-PK", {
                        timeZone: "Asia/Karachi",
                      })}{" "}
                      · {order.items.length}{" "}
                      {order.items.length === 1 ? "item" : "items"}
                    </span>
                  </span>
                  <span
                    className={
                      status === "delivered"
                        ? "shrink-0 bg-black px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] text-white uppercase"
                        : "shrink-0 border border-charcoal/30 px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] text-charcoal uppercase"
                    }
                  >
                    {ORDER_STATUS_LABELS[status]}
                  </span>
                  <span className="hidden shrink-0 text-sm font-semibold text-black sm:block">
                    {formatPKR(order.totalPaisa)}
                  </span>
                  <ChevronRightIcon className="h-4 w-4 shrink-0 text-medium-grey transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-black" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
