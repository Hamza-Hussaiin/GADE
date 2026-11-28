import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import * as orders from "@/server/services/orders";
import { formatOrderNumber, ORDER_STATUS_LABELS, type OrderStatusValue } from "@/lib/order-machine";
import { formatPKR } from "@/lib/money";

export const metadata: Metadata = { title: "My orders — GADE" };

/** Customer order history (M4). */
export default async function MyOrdersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account/orders");
  const list = await orders.listOrdersForUser(user.id);

  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-10 sm:px-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-black">My orders</h1>
        <Link href="/account" className="text-sm text-grey underline">Back to account</Link>
      </div>
      {list.length === 0 ? (
        <p className="mt-6 text-sm text-grey">
          No orders yet. <Link href="/shop" className="underline">Start shopping</Link>.
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-charcoal/20 border border-charcoal/30">
          {list.map((order) => (
            <li key={order.id}>
              <Link href={`/account/orders/${order.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 hover:bg-light-grey">
                <span>
                  <span className="block text-sm font-semibold text-black">{formatOrderNumber(order.number)}</span>
                  <span className="block text-xs text-grey">
                    {order.createdAt.toLocaleDateString("en-PK", { timeZone: "Asia/Karachi" })} · {order.items.length} item(s)
                  </span>
                </span>
                <span className="text-sm text-charcoal">
                  {ORDER_STATUS_LABELS[order.status as OrderStatusValue]}
                </span>
                <span className="text-sm font-medium text-black">{formatPKR(order.totalPaisa)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
