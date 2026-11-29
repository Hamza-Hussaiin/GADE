"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { OrderStatus } from "@prisma/client";
import { transitionAction } from "../actions";

export interface TransitionOption {
  to: OrderStatus;
  label: string;
  needsShipping: boolean;
}

/** Staff status controls — one button per legal next status. */
export default function TransitionPanel({
  orderId,
  options,
}: {
  orderId: string;
  options: TransitionOption[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [courier, setCourier] = useState("");
  const [tracking, setTracking] = useState("");
  const needsShipping = options.some((o) => o.needsShipping);

  if (options.length === 0) {
    return (
      <section className="border border-charcoal/30 p-4">
        <h2 className="text-sm font-semibold tracking-wide text-black uppercase">Status</h2>
        <p className="mt-2 text-sm text-medium-grey">No further actions available for your permissions.</p>
      </section>
    );
  }

  async function run(to: OrderStatus) {
    setBusy(true);
    setError(null);
    const result = await transitionAction({
      orderId,
      to,
      courier: courier || undefined,
      tracking: tracking || undefined,
    });
    setBusy(false);
    if (!result.ok) setError(result.error ?? "Could not update the order.");
    else router.refresh();
  }

  const inputClass =
    "w-full border border-charcoal/40 bg-white px-3 py-2 text-sm text-charcoal focus:border-black focus:outline-none";

  return (
    <section className="border border-charcoal/30 p-4">
      <h2 className="text-sm font-semibold tracking-wide text-black uppercase">Move order to</h2>
      {error && <p className="mt-2 text-sm text-black">{error}</p>}
      {needsShipping && (
        <div className="mt-3 space-y-2">
          <input value={courier} onChange={(e) => setCourier(e.target.value)} placeholder="Courier (e.g. TCS, Leopards)" className={inputClass} />
          <input value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="Tracking number" className={inputClass} />
        </div>
      )}
      <div className="mt-3 flex flex-col gap-2">
        {options.map((option) => (
          <button
            key={option.to}
            type="button"
            disabled={busy}
            onClick={() => void run(option.to)}
            className="bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            {option.label}
          </button>
        ))}
      </div>
    </section>
  );
}
