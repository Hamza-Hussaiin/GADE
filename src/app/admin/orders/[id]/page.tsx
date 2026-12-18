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
  ORDER_STATUS_LABELS,
  stepBackStatuses,
  type OrderStatusValue,
} from "@/lib/order-machine";
import { formatPKR } from "@/lib/money";
import { toWaMe } from "@/lib/pk";
import TransitionPanel from "./TransitionPanel";
import ReturnPanel from "./ReturnPanel";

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
        <h1 className="text-xl font-semibold text-black">{formatPublicOrderId(order)}</h1>
        <div className="flex gap-2">
          {wa && (
            <a
              href={`https://wa.me/${wa}?text=${waText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="border border-black px-4 py-2 text-sm text-black"
            >
              WhatsApp customer
            </a>
          )}
          <Link href={`/admin/orders/${order.id}/print`} className="border border-black px-4 py-2 text-sm text-black">
            Packing slip / label
          </Link>
        </div>
      </div>
      <p className="mt-2 text-sm text-medium-grey">
        Internal order number {formatInternalOrderNumber(order.internalNumber)} · {ORDER_STATUS_LABELS[status]} · Payment: {order.paymentMethod === "cod" ? "Cash on Delivery" : order.paymentMethod} ({order.paymentStatus})
        {brand.email ? ` · Store: ${brand.email}` : ""}
      </p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_340px]">
        <div>
          <div className="overflow-x-auto border border-charcoal/30">
            <table className="w-full text-left text-sm text-charcoal">
              <thead className="bg-light-grey text-xs tracking-wide uppercase">
                <tr><th className="px-4 py-3">Item</th><th className="px-4 py-3">SKU</th><th className="px-4 py-3">Qty</th><th className="px-4 py-3">Price</th></tr>
              </thead>
              <tbody className="divide-y divide-charcoal/20">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">{item.productName}<span className="block text-xs text-medium-grey">{item.variantLabel}</span></td>
                    <td className="px-4 py-3">{item.sku}</td>
                    <td className="px-4 py-3">{item.qty}</td>
                    <td className="px-4 py-3">{formatPKR(item.pricePaisa * item.qty)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="mt-4 max-w-sm space-y-1 text-sm text-charcoal">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatPKR(order.subtotalPaisa)}</dd></div>
            <div className="flex justify-between"><dt>Delivery</dt><dd>{formatPKR(order.shippingPaisa)}</dd></div>
            {order.codFeePaisa > 0 && <div className="flex justify-between"><dt>COD fee</dt><dd>{formatPKR(order.codFeePaisa)}</dd></div>}
            <div className="flex justify-between font-semibold text-black"><dt>Total (collect on delivery)</dt><dd>{formatPKR(order.totalPaisa)}</dd></div>
          </dl>

          <h2 className="mt-8 text-sm font-semibold tracking-wide text-black uppercase">History</h2>
          <ul className="mt-3 space-y-2 text-sm text-medium-grey">
            {order.events.map((event) => (
              <li key={event.id}>
                {event.createdAt.toLocaleString("en-PK", { timeZone: "Asia/Karachi" })} ·{" "}
                {ORDER_STATUS_LABELS[event.toStatus as OrderStatusValue]}
                {event.note ? ` · ${event.note}` : ""}
              </li>
            ))}
          </ul>
        </div>

        <aside className="space-y-6">
          <section className="border border-charcoal/30 p-4">
            <h2 className="text-sm font-semibold tracking-wide text-black uppercase">Customer</h2>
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
