"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cancelOrderAction } from "../actions";

/** Customer-side order buttons (FR-ORD-7, FR-ORD-8). */
export default function OrderActions({
  orderId,
  canCancel,
}: {
  orderId: string;
  canCancel: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!canCancel) return null;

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
      </div>
    </section>
  );
}
