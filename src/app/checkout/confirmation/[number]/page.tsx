import Link from "next/link";

/**
 * Order confirmation (M4). The order was placed by the checkout action;
 * the Public Order ID comes from the URL (GADE-7K4P9X for new
 * orders, FR-ORD-1) and the details live in the customer's account
 * (or the staff queue for guests). This page deliberately loads no
 * order record and shows no customer, item, address or payment
 * details, so knowing or guessing a number cannot expose an order.
 * COD orders start Pending. Staff confirm by phone or WhatsApp
 * (FR-CHK-12).
 */
export default async function ConfirmationPage({
  params,
}: {
  params: Promise<{ number: string }>;
}) {
  const { number } = await params;
  return (
    <div className="rise mx-auto w-full max-w-3xl py-8">
      <h1 className="text-2xl font-semibold text-black">Thank you · Order placed</h1>
      <p className="mt-4 text-sm leading-6 text-charcoal">
        Your order <span className="font-semibold text-black">{number}</span> is
        now <span className="font-semibold text-black">Pending</span>. Our team
        will confirm it by phone or WhatsApp, and you will pay in cash when it
        is delivered.
      </p>
      <p className="mt-3 text-sm leading-6 text-medium-grey">
        Keep your order number handy. You can quote it on WhatsApp any time.
        Signed-in customers can follow the order in My orders, under Account.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/shop" className="inline-flex min-h-11 items-center border border-black px-5 py-2 text-sm text-black">
          Continue shopping
        </Link>
        <Link href="/account/orders" className="inline-flex min-h-11 items-center bg-black px-5 py-2 text-sm text-white">
          View my orders
        </Link>
      </div>
    </div>
  );
}
