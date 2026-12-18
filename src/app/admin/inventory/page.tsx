import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import * as catalog from "@/server/services/catalog";
import * as inventory from "@/server/services/inventory";
import {
  badgeOutlineClass,
  badgeSolidClass,
  cardClass,
  formErrorClass,
  headingClass,
  inputClass,
  pageIntroClass,
  sectionTitleClass,
  smallButtonClass,
  smallSecondaryButtonClass,
  tableClass,
  tableHeadRowClass,
  tableRowClass,
  tableWrapClass,
  tdClass,
  thClass,
} from "@/components/forms";
import SavedNotice from "@/components/SavedNotice";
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
      <p className={pageIntroClass}>
        Two ways to change stock: an adjustment adds or removes a
        number (+10, −2), and Set stock makes the level exactly the
        number you type. Each change writes a movement to the ledger
        and an entry to the audit log. Stock can never go below zero.
      </p>

      {notice ? <SavedNotice text={notice} className="mt-6" /> : null}
      {error ? (
        <p className={`${formErrorClass} mt-6`} role="alert">
          {error}
        </p>
      ) : null}

      <section className={`${cardClass} mt-8`} aria-label="Low stock">
        <h2 className={sectionTitleClass}>Low stock (5 or fewer)</h2>
        {low.length === 0 ? (
          <p className={pageIntroClass}>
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
                <span className={item.stock === 0 ? badgeSolidClass : badgeOutlineClass}>
                  {item.stock === 0 ? "Out of stock" : `${item.stock} left`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8" aria-label="All variants">
        <h2 className={sectionTitleClass}>All variants</h2>
        <div className={`${tableWrapClass} mt-4`}>
          <table className={`${tableClass} min-w-[880px]`}>
            <thead>
              <tr className={tableHeadRowClass}>
                <th className={thClass}>Product</th>
                <th className={thClass}>SKU</th>
                <th className={thClass}>Size / Colour</th>
                <th className={`${thClass} text-right`}>Stock</th>
                <th className={thClass}>Adjust (+ / −) or set</th>
                <th className={thClass}>History</th>
              </tr>
            </thead>
            <tbody>
              {variants.map((variant) => (
                <tr key={variant.variantId} className={tableRowClass}>
                  <td className={`${tdClass} font-medium whitespace-nowrap text-black`}>{variant.productName}</td>
                  <td className={`${tdClass} whitespace-nowrap text-charcoal`}>{variant.sku}</td>
                  <td className={`${tdClass} whitespace-nowrap text-charcoal`}>
                    {[variant.size, variant.colour]
                      .filter(Boolean)
                      .join(" / ") || "No stock"}
                  </td>
                  <td className={`${tdClass} text-right font-bold text-black`}>
                    {variant.stock}
                  </td>
                  <td className={tdClass}>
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
                        <input
                          aria-label={`Stock change for ${variant.sku}`}
                          name="delta"
                          type="number"
                          required
                          className={`${inputClass} w-24 px-3`}
                          placeholder="+10"
                        />
                      </div>
                      <div>
                        <input
                          aria-label={`Note for ${variant.sku}`}
                          name="note"
                          className={`${inputClass} w-36 px-3`}
                          placeholder="Note (optional)"
                        />
                      </div>
                      <button type="submit" className={smallButtonClass}>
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
                        <input
                          aria-label={`Set stock for ${variant.sku} to`}
                          name="target"
                          type="number"
                          min={0}
                          required
                          className={`${inputClass} w-24 px-3`}
                          placeholder="Set to"
                        />
                      </div>
                      <button type="submit" className={smallSecondaryButtonClass}>
                        Set
                      </button>
                    </form>
                  </td>
                  <td className={tdClass}>
                    <Link
                      href={`/admin/inventory?variant=${variant.variantId}`}
                      className="font-semibold whitespace-nowrap text-black underline-offset-4 transition-opacity duration-200 hover:underline hover:opacity-70"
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
          <h2 className={sectionTitleClass}>Movements · {selected.sku}</h2>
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
