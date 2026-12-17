"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PaymentMethod } from "@prisma/client";
import { useCart } from "@/components/cart/use-cart";
import { formatPKR } from "@/lib/money";
import { formatOrderNumber } from "@/lib/order-machine";
import PriceDisplay from "@/components/storefront/PriceDisplay";
import {
  loadCheckoutAction,
  placeOrderAction,
  quoteAction,
  type CheckoutData,
} from "./actions";

/**
 * Checkout (M4, FR-CHK-1..5). The browser cart holds only ids + qty;
 * every price, the shipping fee and the total are recomputed on the
 * server. COD is the launch payment method; online methods appear here
 * automatically when M5 providers are enabled by the Super Admin.
 */

const PROVINCES = [
  "Punjab",
  "Sindh",
  "Khyber Pakhtunkhwa",
  "Balochistan",
  "Gilgit-Baltistan",
  "Azad Jammu and Kashmir",
  "Islamabad Capital Territory",
] as const;

const inputClass =
  "w-full border border-charcoal/40 bg-white px-3.5 py-2.5 text-base text-charcoal placeholder:text-medium-grey focus:border-black sm:text-sm";
const labelClass = "block text-xs font-medium tracking-wide text-charcoal uppercase";

function checkoutId(): string {
  const key = "gade-checkout-id";
  let id = sessionStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(key, id);
  }
  return id;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { items: cart, clear } = useCart();
  const [data, setData] = useState<CheckoutData | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    mobile: "",
    line: "",
    city: "",
    province: "Punjab",
    note: "",
    saveAddress: true,
  });
  const [method, setMethod] = useState<PaymentMethod>("cod");
  const [quote, setQuote] = useState<{ shippingPaisa: number; codFeePaisa: number; totalPaisa: number; subtotalPaisa: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  useEffect(() => {
    if (cart.length === 0) return;
    void loadCheckoutAction(cart, checkoutId()).then((loaded) => {
      if (loaded.needsLogin) {
        router.replace("/login?next=/checkout");
        return;
      }
      setData(loaded);
      if (loaded.user) {
        setForm((f) => ({ ...f, name: loaded.user!.name, email: loaded.user!.email }));
      }
      const def = loaded.addresses.find((a) => a.isDefault) ?? loaded.addresses[0];
      if (def) {
        setForm((f) => ({
          ...f,
          name: def.name,
          mobile: def.mobile,
          line: def.line,
          city: def.city,
          province: def.province,
          note: def.note ?? "",
        }));
      }
    });
  }, [cart, router]);

  useEffect(() => {
    if (!data || cart.length === 0) return;
    const t = setTimeout(() => {
      void quoteAction({ items: cart, city: form.city, province: form.province, paymentMethod: method }).then(setQuote);
    }, 300);
    return () => clearTimeout(t);
  }, [data, cart, form.city, form.province, method]);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const blockedLine = useMemo(
    () => data?.lines.find((l) => !l.available || l.qty > l.availableQty),
    [data],
  );

  async function place(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPlacing(true);
    const result = await placeOrderAction({
      items: cart,
      checkoutId: checkoutId(),
      ...form,
      paymentMethod: method,
    });
    setPlacing(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    sessionStorage.setItem(
      "gade-last-order",
      JSON.stringify({ id: result.orderId, number: result.number }),
    );
    sessionStorage.removeItem("gade-checkout-id");
    clear();
    router.push(`/checkout/confirmation/${formatOrderNumber(result.number)}`);
  }

  if (cart.length === 0) {
    return (
      <div className="rise mx-auto w-full max-w-3xl py-8">
        <p className="text-[11px] font-semibold tracking-[0.3em] text-medium-grey uppercase">GADE · Almost there</p>
      <h1 className="mt-1 text-[26px] font-extrabold tracking-tight text-black sm:text-4xl">Checkout</h1>
        <p className="mt-4 text-sm text-medium-grey">Your cart is empty.</p>
        <Link href="/shop" className="mt-6 inline-flex min-h-11 items-center border border-black px-5 py-2 text-sm text-black">
          Continue shopping
        </Link>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="rise mx-auto w-full max-w-3xl py-8">
        <p className="text-sm text-medium-grey">Preparing your checkout…</p>
      </div>
    );
  }

  return (
    <div className="rise mx-auto w-full max-w-5xl py-2">
      <p className="text-[11px] font-semibold tracking-[0.3em] text-medium-grey uppercase">GADE · Almost there</p>
      <h1 className="mt-1 text-[26px] font-extrabold tracking-tight text-black sm:text-4xl">Checkout</h1>
      <form onSubmit={place} className="mt-6 grid gap-8 sm:mt-8 lg:grid-cols-[1fr_360px] lg:gap-10">
        <div className="space-y-7 sm:space-y-8">
          <section>
            <h2 className="text-sm font-semibold tracking-wide text-black uppercase">Delivery details</h2>
            {data.addresses.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {data.addresses.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({ ...f, name: a.name, mobile: a.mobile, line: a.line, city: a.city, province: a.province, note: a.note ?? "" }))
                    }
                    className="inline-flex min-h-10 items-center border border-charcoal/40 px-3 py-2 text-xs text-charcoal"
                  >
                    {a.label ?? `${a.city} address`}
                  </button>
                ))}
              </div>
            )}
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="co-name">Full name</label>
                <input id="co-name" required value={form.name} onChange={set("name")} className={inputClass} />
              </div>
              <div>
                <label className={labelClass} htmlFor="co-mobile">Mobile (03XX-XXXXXXX)</label>
                <input id="co-mobile" required value={form.mobile} onChange={set("mobile")} className={inputClass} placeholder="0300 1234567" />
              </div>
              {!data.user && (
                <div className="sm:col-span-2">
                  <label className={labelClass} htmlFor="co-email">Email</label>
                  <input id="co-email" type="email" value={form.email} onChange={set("email")} className={inputClass} />
                </div>
              )}
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="co-line">Address</label>
                <input id="co-line" required value={form.line} onChange={set("line")} className={inputClass} placeholder="House, street, area" />
              </div>
              <div>
                <label className={labelClass} htmlFor="co-city">City</label>
                <input id="co-city" required value={form.city} onChange={set("city")} className={inputClass} />
              </div>
              <div>
                <label className={labelClass} htmlFor="co-province">Province</label>
                <select id="co-province" value={form.province} onChange={set("province")} className={inputClass}>
                  {PROVINCES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="co-note">Note (optional)</label>
                <textarea id="co-note" value={form.note} onChange={set("note")} className={inputClass} rows={2} />
              </div>
              {data.user && (
                <label className="flex min-h-11 items-center gap-2 text-sm text-charcoal sm:col-span-2">
                  <input type="checkbox" checked={form.saveAddress} onChange={(e) => setForm((f) => ({ ...f, saveAddress: e.target.checked }))} className="h-4 w-4" />
                  Save this address for next time
                </label>
              )}
            </div>
          </section>

          <section>
            <h2 className="text-sm font-semibold tracking-wide text-black uppercase">Payment</h2>
            <div className="mt-3 space-y-2">
              {data.methods.map((m) => (
                <label key={m.method} className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 border border-charcoal/40 px-4 py-3 text-sm text-charcoal">
                  <input type="radio" name="pay" checked={method === m.method} onChange={() => setMethod(m.method)} className="h-4 w-4" />
                  <span className="font-medium">{m.label}</span>
                  {m.method === "cod" && <span className="w-full pl-7 text-xs text-medium-grey">Pay the courier when your order arrives.</span>}
                </label>
              ))}
              <p className="text-xs text-medium-grey">Easypaisa, JazzCash and card payments are coming soon.</p>
            </div>
          </section>
        </div>

        <aside className="h-fit border border-charcoal/15 bg-white p-4 sm:p-6">
          <h2 className="text-sm font-semibold tracking-wide text-black uppercase">Order summary</h2>
          <ul className="mt-4 space-y-3 text-sm text-charcoal">
            {data.lines.map((l) => (
              <li key={l.variantId} className="flex justify-between gap-3">
                <span>
                  {l.productName} <span className="text-medium-grey">({l.variantLabel}) × {l.qty}</span>
                  {!l.available && <span className="block text-xs text-black">No longer available. Please remove it from your cart.</span>}
                </span>
                <span>
                  <PriceDisplay
                    originalPaisa={l.originalPricePaisa}
                    discountPercent={l.discountPercent}
                    qty={l.qty}
                  />
                </span>
              </li>
            ))}
          </ul>
          <dl className="mt-5 space-y-2 border-t border-charcoal/40 pt-4 text-sm text-charcoal">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{quote ? formatPKR(quote.subtotalPaisa) : "…"}</dd></div>
            <div className="flex justify-between"><dt>Delivery</dt><dd>{quote ? (quote.shippingPaisa === 0 ? "Free" : formatPKR(quote.shippingPaisa)) : "Enter your city"}</dd></div>
            {quote && quote.codFeePaisa > 0 && (
              <div className="flex justify-between"><dt>COD fee</dt><dd>{formatPKR(quote.codFeePaisa)}</dd></div>
            )}
            <div className="flex justify-between bg-black px-3 py-2.5 text-base font-semibold text-white">
              <dt>Total</dt><dd>{quote ? formatPKR(quote.totalPaisa) : "…"}</dd>
            </div>
          </dl>
          {data.freeDeliveryThresholdPaisa && quote && quote.subtotalPaisa < data.freeDeliveryThresholdPaisa && (
            <p className="mt-3 text-xs text-medium-grey">Free delivery on orders over {formatPKR(data.freeDeliveryThresholdPaisa)}.</p>
          )}
          {error && <p className="mt-4 border border-black bg-white px-3 py-2 text-sm text-black">{error}</p>}
          <button
            type="submit"
            disabled={placing || !quote || Boolean(blockedLine)}
            className="mt-5 min-h-12 w-full bg-black px-5 py-3 text-sm font-medium text-white disabled:opacity-50"
          >
            {placing ? "Placing order…" : "Place order"}
          </button>
          <p className="mt-3 text-xs text-medium-grey">By placing this order you agree to our delivery and returns terms shown on the product pages.</p>
        </aside>
      </form>
    </div>
  );
}
