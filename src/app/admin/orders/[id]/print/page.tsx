import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BrandLogo from "@/components/brand/BrandLogo";
import { requirePermission } from "@/server/auth/permissions";
import { getCurrentUser } from "@/server/auth/session";
import { getBrand } from "@/server/services/brand";
import * as orders from "@/server/services/orders";
import { formatOrderNumber } from "@/lib/order-machine";
import { formatPKR } from "@/lib/money";

export const metadata: Metadata = { title: "Packing slip · GADE Admin" };

/**
 * Printable packing slip + shipping label (FR-ORD-11). Carries the
 * current brand logo via BrandLogo (the only way the logo renders) and
 * prints cleanly from the browser.
 */
export default async function PrintOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  requirePermission(user, "orders.view");
  const { id } = await params;
  const order = await orders.getOrderAdmin(id);
  if (!order) notFound();
  const brand = await getBrand();

  return (
    <div className="bg-white text-black">
      <section className="border-b-2 border-black pb-6">
        <BrandLogo logoSrc={brand.logoSrc} tone="dark" className="h-10" />
        <h1 className="mt-6 text-lg font-semibold">Packing slip · {formatOrderNumber(order.number)}</h1>
        <table className="mt-4 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-black">
              <th className="py-2">Item</th><th className="py-2">Variant</th><th className="py-2">SKU</th><th className="py-2">Qty</th><th className="py-2">Price</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.id} className="border-b border-charcoal/30">
                <td className="py-2">{item.productName}</td>
                <td className="py-2">{item.variantLabel}</td>
                <td className="py-2">{item.sku}</td>
                <td className="py-2">{item.qty}</td>
                <td className="py-2">{formatPKR(item.pricePaisa * item.qty)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 text-sm">
          Subtotal {formatPKR(order.subtotalPaisa)} · Delivery {formatPKR(order.shippingPaisa)}
          {order.codFeePaisa > 0 ? ` · COD fee ${formatPKR(order.codFeePaisa)}` : ""} ·{" "}
          <span className="font-semibold">Collect on delivery: {formatPKR(order.totalPaisa)}</span>
        </p>
      </section>

      <section className="mt-8 border-2 border-black p-6">
        <p className="text-xs tracking-wide uppercase">Shipping label · Deliver to</p>
        <p className="mt-3 text-xl font-semibold">{order.customerName}</p>
        <p className="mt-1 text-base">{order.addressLine}</p>
        <p className="text-base">{order.city}, {order.province}</p>
        <p className="mt-2 text-base">{order.mobile}</p>
        <p className="mt-4 text-sm">
          {formatOrderNumber(order.number)} · COD {formatPKR(order.totalPaisa)}
          {order.courier ? ` · ${order.courier} ${order.tracking ?? ""}` : ""}
        </p>
      </section>
      <p className="mt-6 text-xs text-medium-grey">Print this page from your browser (Ctrl+P). The admin chrome is hidden on paper.</p>
    </div>
  );
}
