import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasPermission, requirePermission } from "@/server/auth/permissions";
import { getCurrentUser } from "@/server/auth/session";
import * as orders from "@/server/services/orders";
import { getBrand } from "@/server/services/brand";
import {
  formatInternalOrderNumber,
  formatPublicOrderId,
  nextStatuses,
  paymentMethodLabel,
  paymentStatusLabel,
  ORDER_STATUS_LABELS,
  stepBackStatuses,
  type OrderStatusValue,
} from "@/lib/order-machine";
import { formatPKR } from "@/lib/money";
import { toWaMe } from "@/lib/pk";
import TransitionPanel from "./TransitionPanel";
import ReturnPanel from "./ReturnPanel";
import StatusBadge from "@/components/admin/StatusBadge";
import {
  headingClass,
  pageIntroClass,
  secondaryButtonClass,
  sectionTitleClass,
  tableClass,
  tableHeadRowClass,
  tableRowClass,
  tableWrapClass,
  tdClass,
  thClass,
} from "@/components/forms";

export const metadata: Metadata = { title: "Order · GADE Admin" };

/** Admin order detail (FR-ORD-4, FR-ORD-5, FR-ORD-11, FR-ORD-12). */
export default async function AdminOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  requirePermission(user, "orders.view");
  const { id } = await params;
  const order = await orders.getOrderAdmin(id);
  if (!order) notFound();
  const returnRequest = await orders.getLatestReturnRequest(order.id);
  const brand = await getBrand();
  const status = order.status as OrderStatusValue;
  const wa = toWaMe(order.mobile);
  const waText = encodeURIComponent(
    `Hello ${order.customerName}, this is GADE about your order ${formatPublicOrderId(order)}.`,
  );
  const canAct = (to: OrderStatusValue) => {
    const rule = nextStatuses(status, "staff").includes(to);
    if (!rule || !user) return false;
    const perm =
      to === "canceled"
        ? "orders.cancel"
        : to === "refunded" || (status === "return_requested" && to === "delivered")
          ? "orders.refund"
          : "orders.process";
    return hasPermission(user, perm as never);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={headingClass}>{formatPublicOrderId(order)}</h1>
        <div className="flex gap-2">
          {wa && (
            <a
              href={`https://wa.me/${wa}?text=${waText}`}
              target="_blank"
              rel="noopener noreferrer"
              className={secondaryButtonClass}
            >
              WhatsApp customer
            </a>
          )}
          <Link href={`/admin/orders/${order.id}/print`} className={secondaryButtonClass}>
            Packing slip / label
          </Link>
        </div>
      </div>
      <p className={`${pageIntroClass} flex flex-wrap items-center gap-x-3 gap-y-2`}>
        <span>
          Internal order number {formatInternalOrderNumber(order.internalNumber)}
        </span>
        <StatusBadge status={status} />
        <span>
          {paymentMethodLabel(order.paymentMethod)} ·{" "}
          {paymentStatusLabel(order.paymentStatus)}
        </span>
        {brand.email ? <span>Store: {brand.email}</span> : null}
      </p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_340px]">
        <div>
          <div className={tableWrapClass}>
            <table className={`${tableClass} min-w-[520px]`}>
              <thead>
                <tr className={tableHeadRowClass}>
                  <th className={thClass}>Item</th>
                  <th className={thClass}>SKU</th>
                  <th className={`${thClass} text-right`}>Qty</th>
                  <th className={`${thClass} text-right`}>Price</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => (
                  <tr key={item.id} className={tableRowClass}>
                    <td className={tdClass}>
                      <span className="font-medium text-black">{item.productName}</span>
                      <span className="block text-xs text-medium-grey">{item.variantLabel}</span>
                    </td>
                    <td className={`${tdClass} whitespace-nowrap text-charcoal`}>{item.sku}</td>
                    <td className={`${tdClass} text-right text-charcoal`}>{item.qty}</td>
                    <td className={`${tdClass} text-right font-semibold whitespace-nowrap text-black`}>
                      {formatPKR(item.pricePaisa * item.qty)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="mt-5 max-w-sm space-y-2 border border-charcoal/15 bg-white p-5 text-sm text-charcoal">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatPKR(order.subtotalPaisa)}</dd></div>
            <div className="flex justify-between"><dt>Delivery</dt><dd>{formatPKR(order.shippingPaisa)}</dd></div>
            {order.codFeePaisa > 0 && <div className="flex justify-between"><dt>COD fee</dt><dd>{formatPKR(order.codFeePaisa)}</dd></div>}
            <div className="flex justify-between border-t border-charcoal/15 pt-2 font-bold text-black"><dt>Total (collect on delivery)</dt><dd>{formatPKR(order.totalPaisa)}</dd></div>
          </dl>

          <h2 className={`${sectionTitleClass} mt-10`}>History</h2>
          {order.events.length === 0 ? (
            <p className="mt-3 text-sm text-medium-grey">
              No status changes recorded yet.
            </p>
          ) : (
            <ul className="mt-4 space-y-0 border border-charcoal/15 bg-white px-5 py-2 text-sm">
              {order.events.map((event) => (
                <li
                  key={event.id}
                  className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-charcoal/10 py-3 last:border-b-0"
                >
                  <span className="font-semibold text-black">
                    {ORDER_STATUS_LABELS[event.toStatus as OrderStatusValue]}
                  </span>
                  <span className="text-xs whitespace-nowrap text-medium-grey">
                    {event.createdAt.toLocaleString("en-GB", {
                      timeZone: "Asia/Karachi",
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                  {event.note ? (
                    <span className="w-full text-charcoal">{event.note}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="space-y-6">
          <section className="border border-charcoal/15 bg-white p-5">
            <h2 className="text-[11px] font-bold tracking-[0.18em] text-black uppercase">Customer</h2>
            <p className="mt-2 text-sm leading-6 text-charcoal">
              {order.customerName}
              <br />{order.mobile}
              {order.customerEmail ? <><br />{order.customerEmail}</> : null}
              <br />{order.addressLine}
              <br />{order.city}, {order.province}
              {order.note ? <><br />Note: {order.note}</> : null}
            </p>
            {order.courier && (
              <p className="mt-2 text-sm text-charcoal">Courier: {order.courier} · Tracking: {order.tracking}</p>
            )}
          </section>
          {returnRequest ? (
            <ReturnPanel
              orderId={order.id}
              request={{
                id: returnRequest.id,
                reason: returnRequest.reason,
                photoUrl: returnRequest.photoUrl,
                status: returnRequest.status,
                createdAt: returnRequest.createdAt.toLocaleString("en-PK", {
                  timeZone: "Asia/Karachi",
                }),
              }}
              itemLabels={order.items
                .filter((item) => returnRequest.itemIds.includes(item.id))
                .map((item) => `${item.productName} (${item.variantLabel}) × ${item.qty}`)}
              canResolve={user ? hasPermission(user, "orders.refund") : false}
            />
          ) : null}
          <TransitionPanel
            orderId={order.id}
            options={nextStatuses(status, "staff").filter(canAct).map((to) => ({
              to,
              label: ORDER_STATUS_LABELS[to],
              needsShipping: to === "shipped",
            }))}
            corrections={
              user && hasPermission(user, "orders.process")
                ? stepBackStatuses(status).map((to) => ({
                    to,
                    label: ORDER_STATUS_LABELS[to],
                    needsShipping: false,
                  }))
                : []
            }
          />
        </aside>
      </div>
    </div>
  );
}
