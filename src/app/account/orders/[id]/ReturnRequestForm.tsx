"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createReturnRequestAction } from "../actions";

/**
 * Return request form (FR-ORD-8, final slice): choose the items, give
 * a reason, optionally attach one photo. Posts to the server action
 * which records a ReturnRequest and moves the order to
 * return_requested through the state machine.
 */
export default function ReturnRequestForm({
  orderId,
  items,
}: {
  orderId: string;
  items: Array<{ id: string; label: string }>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <section className="border border-charcoal/30 p-4">
        <h2 className="text-sm font-semibold tracking-wide text-black uppercase">
          Returns
        </h2>
        <p className="mt-2 text-sm text-charcoal">
          Changed your mind or the size is off? Request a return or
          exchange within the return window.
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-3 w-full border border-black px-4 py-2 text-sm text-black transition-colors duration-200 hover:bg-black hover:text-white"
        >
          Request a return or exchange
        </button>
      </section>
    );
  }

  return (
    <section className="border border-charcoal/30 p-4">
      <h2 className="text-sm font-semibold tracking-wide text-black uppercase">
        Request a return or exchange
      </h2>
      {error ? (
        <p className="mt-2 text-sm font-medium text-black" role="alert">
          {error}
        </p>
      ) : null}
      <form
        className="mt-3 flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);
          setBusy(true);
          setError(null);
          void createReturnRequestAction(formData).then((result) => {
            setBusy(false);
            if (!result.ok) {
              setError(result.error ?? "Could not send the return request.");
            } else {
              router.refresh();
            }
          });
        }}
      >
        <input type="hidden" name="orderId" value={orderId} />
        <fieldset>
          <legend className="text-xs font-semibold tracking-[0.14em] text-charcoal uppercase">
            Items to return
          </legend>
          <div className="mt-2 flex flex-col gap-1.5">
            {items.map((item) => (
              <label key={item.id} className="flex items-center gap-2 text-sm text-charcoal">
                <input
                  type="checkbox"
                  name="itemIds"
                  value={item.id}
                  defaultChecked
                  className="h-4 w-4 accent-black"
                />
                {item.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="return-reason" className="text-xs font-semibold tracking-[0.14em] text-charcoal uppercase">
            Reason
          </label>
          <textarea
            id="return-reason"
            name="reason"
            required
            rows={3}
            placeholder="For example: size exchange, M is tight"
            className="mt-1.5 w-full border border-charcoal/40 px-3 py-2 text-sm text-charcoal focus:border-black focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="return-photo" className="text-xs font-semibold tracking-[0.14em] text-charcoal uppercase">
            Photo (optional)
          </label>
          <input
            id="return-photo"
            name="photo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="mt-1.5 w-full border border-charcoal/40 px-3 py-2 text-sm text-charcoal focus:border-black focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="bg-black px-4 py-2.5 text-sm text-white disabled:opacity-50"
        >
          {busy ? "Sending..." : "Send return request"}
        </button>
      </form>
    </section>
  );
}
