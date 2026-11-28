"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cancelOrderAction, requestReturnAction } from "../actions";

/** Customer-side order buttons (FR-ORD-7, FR-ORD-8). */
export default function OrderActions({
  orderId,
  canCancel,
  canReturn,
}: {
  orderId: string;
  canCancel: boolean;
  canReturn: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [showReturn, setShowReturn] = useState(false);

  if (!canCancel && !canReturn) return null;

  async function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true);
    setError(null);
    const result = await action();
    setBusy(false);
    if (!result.ok) setError(result.error ?? "Something went wrong.");
    else router.refresh();
  }

  return (
    <section className="border border-charcoal/30 p-4">
      <h2 className="text-sm font-semibold tracking-wide text-black uppercase">Need changes?</h2>
      {error && <p className="mt-2 text-sm text-black">{error}</p>}
      <div className="mt-3 flex flex-col gap-2">
        {canCancel && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(() => cancelOrderAction(orderId))}
            className="border border-black px-4 py-2 text-sm text-black disabled:opacity-50"
          >
            Cancel this order
          </button>
        )}
        {canReturn && !showReturn && (
          <button
            type="button"
            onClick={() => setShowReturn(true)}
            className="border border-black px-4 py-2 text-sm text-black"
          >
            Request a return or exchange
          </button>
        )}
        {canReturn && showReturn && (
          <>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Items and reason (e.g. size exchange)"
              rows={3}
              className="w-full border border-charcoal/40 px-3 py-2 text-sm text-charcoal focus:border-black focus:outline-none"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => requestReturnAction(orderId, note))}
              className="bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
            >
              Send return request
            </button>
          </>
        )}
      </div>
    </section>
  );
}
