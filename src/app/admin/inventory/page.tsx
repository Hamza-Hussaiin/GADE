import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import * as catalog from "@/server/services/catalog";
import * as inventory from "@/server/services/inventory";
import {
  buttonClass,
  cardClass,
  formErrorClass,
  headingClass,
  inputClass,
  noticeClass,
} from "@/components/forms";
import { adjustStockAction, setStockAction } from "./actions";

export const metadata: Metadata = {
  title: "Inventory",
  description: "GADE stock levels and movements.",
};

export const dynamic = "force-dynamic";

function formatDateTime(value: Date): string {
  return value.toLocaleString("en-GB", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/**
 * Inventory admin (M2). Guarded by `inventory.manage`. Adjustments
 * are signed deltas (+10 / -2) with an optional note; every one goes
 * through the inventory service, which writes the ledger row in the
 * same transaction and refuses to take stock below zero.
 */
export default async function AdminInventoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    notice?: string;
    error?: string;
    variant?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const { notice, error, variant: selectedVariantId } = await searchParams;

  if (!hasPermission(user, "inventory.manage")) {
    return (
      <div>
        <h1 className={headingClass}>Inventory</h1>
        <p className={`${formErrorClass} mt-6`} role="alert">
          You do not have permission to manage inventory
          (inventory.manage).
        </p>
      </div>
    );
  }

  const variants = await catalog.listInventoryVariants();
  const low = await inventory.lowStock();
  const selected = selectedVariantId
    ? variants.find((v) => v.variantId === selectedVariantId)
    : undefined;
  const movements = selected
    ? await inventory.getMovements(selected.variantId)
    : [];

  return (
    <div>
      <h1 className={headingClass}>Inventory</h1>
      <p className="mt-2 text-sm text-medium-grey">
        Two ways to change stock: an adjustment adds or removes a
        number (+10, −2), and Set stock makes the level exactly the
        number you type. Each change writes a movement to the ledger
        and an entry to the audit log. Stock can never go below zero.
      </p>

      {notice ? (
        <p className={`${noticeClass} mt-6`} role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className={`${formErrorClass} mt-6`} role="alert">
          {error}
        </p>
      ) : null}

      <section className={`${cardClass} mt-8`} aria-label="Low stock">
        <h2 className="text-lg font-semibold text-black">
          Low stock (5 or fewer)
        </h2>
        {low.length === 0 ? (
          <p className="mt-2 text-sm text-medium-grey">
            Nothing is running low.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-charcoal/10 text-sm">
            {low.map((item) => (
              <li key={item.variantId} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  {item.productName} · {item.sku}
                  {item.size ? ` · ${item.size}` : ""}
                  {item.colour ? ` · ${item.colour}` : ""}
                </span>
                <span className="font-medium text-black">
                  {item.stock} left
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8" aria-label="All variants">
        <h2 className="text-lg font-semibold text-black">All variants</h2>
        <div className="mt-4 overflow-x-auto border border-charcoal/20 bg-white">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-charcoal/20 text-xs tracking-wide text-medium-grey uppercase">
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">SKU</th>
                <th className="px-4 py-3 font-medium">Size / Colour</th>
                <th className="px-4 py-3 font-medium">Stock</th>
                <th className="px-4 py-3 font-medium">Adjust (+ / −) or set</th>
                <th className="px-4 py-3 font-medium">History</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal/10">
              {variants.map((variant) => (
                <tr key={variant.variantId}>
                  <td className="px-4 py-3">{variant.productName}</td>
                  <td className="px-4 py-3">{variant.sku}</td>
                  <td className="px-4 py-3">
                    {[variant.size, variant.colour]
                      .filter(Boolean)
                      .join(" / ") || "No stock"}
                  </td>
                  <td className="px-4 py-3 font-medium text-black">
                    {variant.stock}
                  </td>
                  <td className="px-4 py-3">
                    <form
                      action={adjustStockAction}
                      className="flex items-end gap-2"
                    >
                      <input
                        type="hidden"
                        name="variantId"
                        value={variant.variantId}
                      />
                      <div>
                        <label
                          htmlFor={`delta-${variant.variantId}`}
                          className="sr-only"
                        >
                          Stock change for {variant.sku}
                        </label>
                        <input
                          id={`delta-${variant.variantId}`}
                          name="delta"
                          type="number"
                          required
                          className={`${inputClass} w-24`}
                          placeholder="+10"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`note-${variant.variantId}`}
                          className="sr-only"
                        >
                          Note for {variant.sku}
                        </label>
                        <input
                          id={`note-${variant.variantId}`}
                          name="note"
                          className={`${inputClass} w-36`}
                          placeholder="Note (optional)"
                        />
                      </div>
                      <button type="submit" className={buttonClass}>
                        Apply
                      </button>
                    </form>
                    <form
                      action={setStockAction}
                      className="mt-2 flex items-end gap-2"
                    >
                      <input
                        type="hidden"
                        name="variantId"
                        value={variant.variantId}
                      />
                      <div>
                        <label
                          htmlFor={`target-${variant.variantId}`}
                          className="sr-only"
                        >
                          Set stock for {variant.sku} to
                        </label>
                        <input
                          id={`target-${variant.variantId}`}
                          name="target"
                          type="number"
                          min={0}
                          required
                          className={`${inputClass} w-24`}
                          placeholder="Set to"
                        />
                      </div>
                      <button type="submit" className={buttonClass}>
                        Set
                      </button>
                    </form>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/inventory?variant=${variant.variantId}`}
                      className="font-semibold text-black transition-opacity duration-200 hover:opacity-70"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selected ? (
        <section className={`${cardClass} mt-8`} aria-label="Movement history">
          <h2 className="text-lg font-semibold text-black">
            Movements · {selected.sku}
          </h2>
          <p className="mt-1 text-sm text-medium-grey">
            {selected.productName} · current stock {selected.stock}. The
            ledger sums to the current stock.
          </p>
          {movements.length === 0 ? (
            <p className="mt-3 text-sm text-medium-grey">
              No movements recorded yet (history is stored once a database
              is connected).
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-charcoal/10 text-sm">
              {movements.map((movement) => (
                <li
                  key={movement.id}
                  className="flex flex-wrap justify-between gap-2 py-2"
                >
                  <span>
                    {movement.delta > 0 ? `+${movement.delta}` : movement.delta}{" "}
                    · {movement.reason}
                    {movement.note ? ` · ${movement.note}` : ""}
                  </span>
                  <span className="text-medium-grey">
                    {formatDateTime(movement.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
