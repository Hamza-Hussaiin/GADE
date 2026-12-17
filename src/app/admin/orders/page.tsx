import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/server/auth/permissions";
import { getCurrentUser } from "@/server/auth/session";
import * as orders from "@/server/services/orders";
import { formatInternalOrderNumber, formatPublicOrderId, ORDER_STATUSES, ORDER_STATUS_LABELS, type OrderStatusValue } from "@/lib/order-machine";
import { formatPKR } from "@/lib/money";

export const metadata: Metadata = { title: "Orders · GADE Admin" };

const inputClass =
  "border border-charcoal/40 bg-white px-3 py-2 text-sm text-charcoal focus:border-black focus:outline-none";

/** Admin order list with FR-ORD-10 filters. */
export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; payment?: string; city?: string; q?: string }>;
}) {
  const user = await getCurrentUser();
  requirePermission(user, "orders.view");
  const sp = await searchParams;
  const list = await orders.listOrdersAdmin({
    status: sp.status,
    paymentMethod: sp.payment,
    city: sp.city,
    search: sp.q,
  });

  return (
    <div>
      <h1 className="text-xl font-semibold text-black">Orders</h1>
      <form method="get" className="mt-5 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Search order ID, internal number, name, phone" className={inputClass} />
        <input name="city" defaultValue={sp.city ?? ""} placeholder="City" className={inputClass} />
        <select name="status" defaultValue={sp.status ?? ""} className={inputClass}>
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>
          ))}
        </select>
        <select name="payment" defaultValue={sp.payment ?? ""} className={inputClass}>
          <option value="">All payment methods</option>
          <option value="cod">Cash on Delivery</option>
          <option value="easypaisa">Easypaisa</option>
          <option value="jazzcash">JazzCash</option>
          <option value="card">Card</option>
        </select>
        <button type="submit" className="bg-black px-4 py-2 text-sm text-white">Filter</button>
      </form>

      {list.length === 0 ? (
        <p className="mt-6 text-sm text-medium-grey">No orders match.</p>
      ) : (
        <div className="mt-6 overflow-x-auto border border-charcoal/30">
          <table className="w-full text-left text-sm text-charcoal">
            <thead className="bg-light-grey text-xs tracking-wide uppercase">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">City</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Placed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal/20">
              {list.map((order) => (
                <tr key={order.id} className="hover:bg-light-grey">
                  <td className="px-4 py-3">
                    <Link href={`/admin/orders/${order.id}`} className="font-semibold text-black transition-opacity duration-200 hover:opacity-70">
                      {formatPublicOrderId(order)}
                      <span className="block text-xs font-normal text-medium-grey">
                        Internal {formatInternalOrderNumber(order.internalNumber)}
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3">{order.customerName}<span className="block text-xs text-medium-grey">{order.mobile}</span></td>
                  <td className="px-4 py-3">{order.city}</td>
                  <td className="px-4 py-3">{ORDER_STATUS_LABELS[order.status as OrderStatusValue]}</td>
                  <td className="px-4 py-3">{order.paymentMethod === "cod" ? "COD" : order.paymentMethod} · {order.paymentStatus}</td>
                  <td className="px-4 py-3">{formatPKR(order.totalPaisa)}</td>
                  <td className="px-4 py-3">{order.createdAt.toLocaleDateString("en-PK", { timeZone: "Asia/Karachi" })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
