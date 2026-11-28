import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import * as orders from "@/server/services/orders";
import {
  customerCanCancel,
  formatOrderNumber,
  ORDER_STATUS_LABELS,
  type OrderStatusValue,
} from "@/lib/order-machine";
import { formatPKR } from "@/lib/money";
import OrderActions from "./OrderActions";

export const metadata: Metadata = { title: "Order · GADE" };

/** Customer order detail: items, totals, delivery, event timeline. */
export default async function MyOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account/orders");
  const { id } = await params;
  const order = await orders.getOrderForUser(user.id, id);
  if (!order) notFound();
  const status = order.status as OrderStatusValue;

  return (
    <div className="rise mx-auto w-full max-w-4xl py-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-black">{formatOrderNumber(order.number)}</h1>
        <span className="border border-charcoal/30 px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-charcoal uppercase">
          {ORDER_STATUS_LABELS[status]}
        </span>
      </div>
      <p className="mt-2 text-sm text-medium-grey">
        Placed {order.createdAt.toLocaleString("en-PK", { timeZone: "Asia/Karachi" })} · Cash on Delivery
        {order.paymentStatus === "cod_collected" ? " · Paid to courier" : " · Pay on delivery"}
      </p>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_320px]">
        <section>
          <h2 className="text-sm font-semibold tracking-wide text-black uppercase">Items</h2>
          <ul className="mt-3 divide-y divide-charcoal/10 border border-charcoal/15">
            {order.items.map((item) => (
              <li key={item.id} className="flex justify-between px-4 py-3 text-sm text-charcoal">
                <span>
                  {item.productName} <span className="text-medium-grey">({item.variantLabel}) × {item.qty}</span>
                </span>
                <span>{formatPKR(item.pricePaisa * item.qty)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-1 text-sm text-charcoal">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatPKR(order.subtotalPaisa)}</dd></div>
            <div className="flex justify-between"><dt>Delivery</dt><dd>{order.shippingPaisa === 0 ? "Free" : formatPKR(order.shippingPaisa)}</dd></div>
            {order.codFeePaisa > 0 && (
              <div className="flex justify-between"><dt>COD fee</dt><dd>{formatPKR(order.codFeePaisa)}</dd></div>
            )}
            <div className="flex justify-between font-semibold text-black"><dt>Total</dt><dd>{formatPKR(order.totalPaisa)}</dd></div>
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
        </section>

        <aside className="space-y-6">
          <section className="border border-charcoal/15 p-4">
            <h2 className="text-sm font-semibold tracking-wide text-black uppercase">Delivery</h2>
            <p className="mt-2 text-sm leading-6 text-charcoal">
              {order.customerName}
              <br />{order.addressLine}
              <br />{order.city}, {order.province}
              <br />{order.mobile}
            </p>
            {order.courier && (
              <p className="mt-2 text-sm text-charcoal">
                Courier: {order.courier}
                {order.tracking ? ` · Tracking: ${order.tracking}` : ""}
              </p>
            )}
          </section>
          <OrderActions
            orderId={order.id}
            canCancel={customerCanCancel(status)}
            canReturn={status === "delivered"}
          />
          <Link href="/account/orders" className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.15em] text-charcoal uppercase transition-colors duration-200 hover:text-black">← All orders</Link>
        </aside>
      </div>
    </div>
  );
}
