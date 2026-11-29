import type { Metadata } from "next";
import { requirePermission } from "@/server/auth/permissions";
import { getCurrentUser } from "@/server/auth/session";
import * as orders from "@/server/services/orders";
import { formatPKR } from "@/lib/money";
import ShippingForms from "./ShippingForms";

export const metadata: Metadata = { title: "Shipping and checkout · GADE Admin" };

/** Shipping zones + checkout settings (FR-CHK-2, FR-CHK-4, FR-CHK-7). */
export default async function AdminShippingPage() {
  const user = await getCurrentUser();
  requirePermission(user, "settings.manage");
  const [zones, settings] = await Promise.all([
    orders.listZones(),
    orders.getCheckoutSettings(),
  ]);

  return (
    <div>
      <h1 className="text-xl font-semibold text-black">Shipping &amp; checkout</h1>
      <p className="mt-2 max-w-2xl text-sm text-medium-grey">
        Delivery fees come from zones: a city zone beats a province zone, which beats the
        nationwide fallback. Amounts are entered in rupees and stored as paisa.
      </p>

      <section className="mt-8">
        <h2 className="text-sm font-semibold tracking-wide text-black uppercase">Zones</h2>
        {zones.length === 0 ? (
          <p className="mt-3 text-sm text-medium-grey">No zones yet. Delivery is free until you add one.</p>
        ) : (
          <ul className="mt-3 divide-y divide-charcoal/20 border border-charcoal/30">
            {zones.map((zone) => (
              <li key={zone.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm text-charcoal">
                <span>
                  <span className="font-medium text-black">{zone.name}</span>{" "}
                  <span className="text-medium-grey">
                    ({zone.matchType}{zone.matchValue ? `: ${zone.matchValue}` : ""})
                  </span>
                </span>
                <span>{zone.isActive ? formatPKR(zone.feePaisa) : "Inactive"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ShippingForms
        zones={zones.map((z) => ({
          id: z.id,
          name: z.name,
          matchType: z.matchType as "city" | "province" | "all",
          matchValue: z.matchValue ?? "",
          feePaisa: z.feePaisa,
          isActive: z.isActive,
        }))}
        settings={{
          allowGuestCheckout: settings.allowGuestCheckout,
          codEnabled: settings.raw["pay.cod_enabled"] !== false,
          codFeePaisa: settings.codFeePaisa,
          freeDeliveryThresholdPaisa: settings.freeDeliveryThresholdPaisa,
        }}
      />
    </div>
  );
}
