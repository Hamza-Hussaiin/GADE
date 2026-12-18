"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { OrderStatus } from "@prisma/client";
import { transitionAction } from "../actions";
import ConfirmPanel from "@/components/admin/ConfirmPanel";
import {
  buttonClass,
  formErrorClass,
  inputClass,
  secondaryButtonClass,
  pageIntroClass,
} from "@/components/forms";

export interface TransitionOption {
  to: OrderStatus;
  label: string;
  needsShipping: boolean;
}

interface PendingMove {
  to: OrderStatus;
  label: string;
  needsShipping: boolean;
  correction: boolean;
}

/**
 * Staff status controls (order status safety slice, FR-ORD-3/5).
 *
 * Nothing applies on the first click: a forward move opens a confirm
 * panel that names the target status and warns the customer will be
 * emailed, and only Confirm calls the server action, so a misclick
 * can never email the customer. A step back is offered as a separate
 * correction that never emails the customer.
 */
export default function TransitionPanel({
  orderId,
  options,
  corrections = [],
}: {
  orderId: string;
  options: TransitionOption[];
  corrections?: TransitionOption[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [courier, setCourier] = useState("");
  const [tracking, setTracking] = useState("");
  const [pending, setPending] = useState<PendingMove | null>(null);
  const needsShipping = options.some((o) => o.needsShipping);

  if (options.length === 0 && corrections.length === 0) {
    return (
      <section className="border border-charcoal/15 bg-white p-5">
        <h2 className="text-[11px] font-bold tracking-[0.18em] text-black uppercase">Status</h2>
        <p className={pageIntroClass}>No further actions available for your permissions.</p>
      </section>
    );
  }

  async function run(move: PendingMove) {
    setBusy(true);
    setError(null);
    const result = await transitionAction({
      orderId,
      to: move.to,
      courier: courier || undefined,
      tracking: tracking || undefined,
      correction: move.correction || undefined,
    });
    setBusy(false);
    setPending(null);
    if (!result.ok) setError(result.error ?? "Could not update the order.");
    else router.refresh();
  }

  return (
    <section className="border border-charcoal/15 bg-white p-5">
      <h2 className="text-[11px] font-bold tracking-[0.18em] text-black uppercase">Move order to</h2>
      {error && <p className={`${formErrorClass} mt-3`} role="alert">{error}</p>}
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
            disabled={busy || pending !== null}
            onClick={() => setPending({ ...option, correction: false })}
            className={`${buttonClass} w-full`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {pending && (
        <div className="mt-4">
          <ConfirmPanel
            title="Confirm status change"
            subject={pending.label}
            role="dialog"
            ariaLabel="Confirm status change"
            actions={
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPending(null)}
                  className={secondaryButtonClass}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(pending)}
                  className={buttonClass}
                >
                  Confirm
                </button>
              </>
            }
          >
            {pending.correction ? (
              <p>
                Step this order back to {pending.label}? This is an
                internal correction. The customer will not be emailed.
              </p>
            ) : (
              <p>
                Move this order to {pending.label}? The customer will
                be emailed about this change
                {pending.to === "canceled"
                  ? " and the team will be notified."
                  : "."}
              </p>
            )}
            {pending.needsShipping && courier.trim() && tracking.trim() && (
              <p className="mt-2">
                Courier: {courier.trim()} · Tracking: {tracking.trim()}
              </p>
            )}
          </ConfirmPanel>
        </div>
      )}

      {corrections.length > 0 && (
        <div className="mt-6">
          <h3 className="text-[11px] font-bold tracking-[0.18em] text-black uppercase">Correct a mistake</h3>
          <p className="mt-1 text-sm text-medium-grey">
            Step the order one status back. No email is sent.
          </p>
          <div className="mt-3 flex flex-col gap-2">
            {corrections.map((option) => (
              <button
                key={option.to}
                type="button"
                disabled={busy || pending !== null}
                onClick={() => setPending({ ...option, correction: true })}
                className={`${secondaryButtonClass} w-full`}
              >
                Step back to {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
