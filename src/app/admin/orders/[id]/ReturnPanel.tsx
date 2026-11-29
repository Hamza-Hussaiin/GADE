"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { resolveReturnAction } from "../actions";

/**
 * Return request resolution (FR-ORD-8/9, final slice): the customer's
 * reason, items and photo, with Refund (restocks + marks the payment
 * refunded) and Decline (order returns to Delivered) actions. COD
 * refunds are paid manually by staff; the note field records the
 * reference.
 */
export default function ReturnPanel({
  orderId,
  request,
  itemLabels,
  canResolve,
}: {
  orderId: string;
  request: {
    id: string;
    reason: string;
    photoUrl: string | null;
    status: string;
    createdAt: string;
  };
  itemLabels: string[];
  canResolve: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");

  async function resolve(decision: "refunded" | "declined") {
    setBusy(true);
    setError(null);
    const result = await resolveReturnAction({
      requestId: request.id,
      orderId,
      decision,
      note: note || undefined,
    });
    setBusy(false);
    if (!result.ok) setError(result.error ?? "Could not resolve the return.");
    else router.refresh();
  }

  return (
    <section className="border border-black p-4">
      <h2 className="text-sm font-semibold tracking-wide text-black uppercase">
        Return request
      </h2>
      <p className="mt-2 text-sm leading-6 text-charcoal">
        Status:{" "}
        <span className="font-semibold text-black">
          {request.status === "pending"
            ? "Awaiting decision"
            : request.status === "refunded"
              ? "Refunded"
              : "Declined"}
        </span>
        <br />
        Requested {request.createdAt}
        <br />
        Reason: {request.reason}
      </p>
      {itemLabels.length > 0 ? (
        <ul className="mt-2 list-disc pl-5 text-sm text-charcoal">
          {itemLabels.map((label) => (
            <li key={label}>{label}</li>
          ))}
        </ul>
      ) : null}
      {request.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- small customer photo thumb
        <img
          src={request.photoUrl}
          alt="Photo attached to the return request"
          className="mt-3 h-24 w-24 bg-light-grey object-cover"
        />
      ) : null}
      {request.status === "pending" && canResolve ? (
        <div className="mt-4 flex flex-col gap-2">
          {error ? (
            <p className="text-sm font-medium text-black" role="alert">
              {error}
            </p>
          ) : null}
          <label className="text-xs font-semibold tracking-[0.14em] text-charcoal uppercase" htmlFor="return-note">
            Note or refund reference
          </label>
          <input
            id="return-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="For COD: how the refund was sent"
            className="border border-charcoal/40 px-3 py-2 text-sm text-charcoal focus:border-black focus:outline-none"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void resolve("refunded")}
              className="flex-1 bg-black px-4 py-2.5 text-sm text-white disabled:opacity-50"
            >
              Approve and refund
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void resolve("declined")}
              className="flex-1 border border-black px-4 py-2.5 text-sm text-black disabled:opacity-50"
            >
              Decline
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
