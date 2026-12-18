import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/server/auth/permissions";
import { getCurrentUser } from "@/server/auth/session";
import * as orders from "@/server/services/orders";
import {
  formatInternalOrderNumber,
  formatPublicOrderId,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  paymentMethodLabel,
  paymentStatusLabel,
} from "@/lib/order-machine";
import { formatPKR } from "@/lib/money";
import StatusBadge from "@/components/admin/StatusBadge";
import {
  buttonClass,
  emptyStateClass,
  headingClass,
  inputClass,
  pageIntroClass,
  tableClass,
  tableHeadRowClass,
  tableRowClass,
  tableWrapClass,
  tdClass,
  thClass,
} from "@/components/forms";

export const metadata: Metadata = { title: "Orders · GADE Admin" };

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
      <h1 className={headingClass}>Orders</h1>
      <p className={pageIntroClass}>
        Every order with its public ID for the customer and the
        internal number for the store. Search accepts either one.
      </p>
      <form method="get" className="mt-6 grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
        <input
          name="q"
          defaultValue={sp.q ?? ""}
          placeholder="Order ID, internal number, name or phone"
          aria-label="Search orders"
          className={inputClass}
        />
        <input
          name="city"
          defaultValue={sp.city ?? ""}
          placeholder="City"
          aria-label="City"
          className={inputClass}
        />
        <select name="status" defaultValue={sp.status ?? ""} aria-label="Status" className={inputClass}>
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>
          ))}
        </select>
        <select name="payment" defaultValue={sp.payment ?? ""} aria-label="Payment method" className={inputClass}>
          <option value="">All payment methods</option>
          <option value="cod">Cash on Delivery</option>
          <option value="easypaisa">Easypaisa</option>
          <option value="jazzcash">JazzCash</option>
          <option value="card">Card</option>
        </select>
        <button type="submit" className={buttonClass}>Filter</button>
      </form>

      {list.length === 0 ? (
        <p className={`${emptyStateClass} mt-8`}>
          No orders match these filters yet.
        </p>
      ) : (
        <div className={`${tableWrapClass} mt-8`}>
          <table className={`${tableClass} min-w-[760px]`}>
            <thead>
              <tr className={tableHeadRowClass}>
                <th className={thClass}>Order</th>
                <th className={thClass}>Customer</th>
                <th className={thClass}>City</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>Payment</th>
                <th className={`${thClass} text-right`}>Total</th>
                <th className={thClass}>Placed</th>
              </tr>
            </thead>
            <tbody>
              {list.map((order) => (
                <tr key={order.id} className={tableRowClass}>
                  <td className={tdClass}>
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="font-semibold whitespace-nowrap text-black underline-offset-4 transition-opacity duration-200 hover:underline hover:opacity-70"
                    >
                      {formatPublicOrderId(order)}
                    </Link>
                    <span className="block text-xs whitespace-nowrap text-medium-grey">
                      Internal {formatInternalOrderNumber(order.internalNumber)}
                    </span>
                  </td>
                  <td className={tdClass}>
                    <span className="font-medium text-black">{order.customerName}</span>
                    <span className="block text-xs whitespace-nowrap text-medium-grey">{order.mobile}</span>
                  </td>
                  <td className={`${tdClass} text-charcoal`}>{order.city}</td>
                  <td className={tdClass}>
                    <StatusBadge status={order.status} />
                  </td>
                  <td className={`${tdClass} text-charcoal`}>
                    {paymentMethodLabel(order.paymentMethod)}
                    <span className="block text-xs whitespace-nowrap text-medium-grey">
                      {paymentStatusLabel(order.paymentStatus)}
                    </span>
                  </td>
                  <td className={`${tdClass} text-right font-semibold whitespace-nowrap text-black`}>
                    {formatPKR(order.totalPaisa)}
                  </td>
                  <td className={`${tdClass} whitespace-nowrap text-charcoal`}>
                    {order.createdAt.toLocaleDateString("en-GB", {
                      timeZone: "Asia/Karachi",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
