"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteZoneAction, saveCheckoutSettingsAction, saveZoneAction } from "./actions";

export interface ZoneFormData {
  id: string;
  name: string;
  matchType: "city" | "province" | "all";
  matchValue: string;
  feePaisa: number;
  isActive: boolean;
}

import {
  buttonClass,
  formErrorClass,
  inputClass,
  labelClass,
  sectionTitleClass,
  smallSecondaryButtonClass,
} from "@/components/forms";

export default function ShippingForms({
  zones,
  settings,
}: {
  zones: ZoneFormData[];
  settings: {
    allowGuestCheckout: boolean;
    codEnabled: boolean;
    codFeePaisa: number;
    freeDeliveryThresholdPaisa: number | null;
  };
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [zone, setZone] = useState({ name: "", matchType: "city" as "city" | "province" | "all", matchValue: "", feeRupees: "", isActive: true });
  const [cfg, setCfg] = useState({
    allowGuestCheckout: settings.allowGuestCheckout,
    codEnabled: settings.codEnabled,
    codFeeRupees: settings.codFeePaisa ? String(settings.codFeePaisa / 100) : "",
    freeThresholdRupees: settings.freeDeliveryThresholdPaisa ? String(settings.freeDeliveryThresholdPaisa / 100) : "",
  });

  async function run(action: () => Promise<{ ok: boolean; error?: string }>, resetZone = false) {
    setBusy(true);
    setError(null);
    const result = await action();
    setBusy(false);
    if (!result.ok) setError(result.error ?? "Something went wrong.");
    else {
      if (resetZone) setZone({ name: "", matchType: "city", matchValue: "", feeRupees: "", isActive: true });
      router.refresh();
    }
  }

  return (
    <div className="mt-6 space-y-6">
      {error && <p className={formErrorClass} role="alert">{error}</p>}

      <section className="border border-charcoal/15 bg-white p-5 sm:p-6">
        <h2 className={sectionTitleClass}>Add a zone</h2>
        <form
          className="mt-3 grid max-w-3xl gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => saveZoneAction(zone), true);
          }}
        >
          <div>
            <label className={labelClass}>Name</label>
            <input required value={zone.name} onChange={(e) => setZone({ ...zone, name: e.target.value })} className={inputClass} placeholder="Karachi" />
          </div>
          <div>
            <label className={labelClass}>Match by</label>
            <select value={zone.matchType} onChange={(e) => setZone({ ...zone, matchType: e.target.value as typeof zone.matchType })} className={inputClass}>
              <option value="city">City</option>
              <option value="province">Province</option>
              <option value="all">Everywhere (fallback)</option>
            </select>
          </div>
          {zone.matchType !== "all" && (
            <div>
              <label className={labelClass}>{zone.matchType === "city" ? "City" : "Province"}</label>
              <input required value={zone.matchValue} onChange={(e) => setZone({ ...zone, matchValue: e.target.value })} className={inputClass} />
            </div>
          )}
          <div>
            <label className={labelClass}>Fee (PKR)</label>
            <input required inputMode="decimal" value={zone.feeRupees} onChange={(e) => setZone({ ...zone, feeRupees: e.target.value })} className={inputClass} placeholder="250" />
          </div>
          <label className="flex items-center gap-2 text-sm text-charcoal">
            <input type="checkbox" checked={zone.isActive} onChange={(e) => setZone({ ...zone, isActive: e.target.checked })} /> Active
          </label>
          <div>
            <button type="submit" disabled={busy} className={buttonClass}>Add zone</button>
          </div>
        </form>
        {zones.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {zones.map((z) => (
              <button
                key={z.id}
                type="button"
                disabled={busy}
                onClick={() => void run(() => deleteZoneAction(z.id))}
                className={smallSecondaryButtonClass}
              >
                Delete {z.name}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="border border-charcoal/15 bg-white p-5 sm:p-6">
        <h2 className={sectionTitleClass}>Checkout settings</h2>
        <form
          className="mt-3 max-w-xl space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => saveCheckoutSettingsAction(cfg));
          }}
        >
          <label className="flex items-center gap-2 text-sm text-charcoal">
            <input type="checkbox" checked={cfg.allowGuestCheckout} onChange={(e) => setCfg({ ...cfg, allowGuestCheckout: e.target.checked })} />
            Allow guest checkout (off by default, customers log in first)
          </label>
          <label className="flex items-center gap-2 text-sm text-charcoal">
            <input type="checkbox" checked={cfg.codEnabled} onChange={(e) => setCfg({ ...cfg, codEnabled: e.target.checked })} />
            Cash on Delivery enabled
          </label>
          <div>
            <label className={labelClass}>COD fee (PKR, blank = none)</label>
            <input inputMode="decimal" value={cfg.codFeeRupees} onChange={(e) => setCfg({ ...cfg, codFeeRupees: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Free delivery over (PKR, blank = no threshold)</label>
            <input inputMode="decimal" value={cfg.freeThresholdRupees} onChange={(e) => setCfg({ ...cfg, freeThresholdRupees: e.target.value })} className={inputClass} />
          </div>
          <button type="submit" disabled={busy} className={buttonClass}>Save settings</button>
        </form>
      </section>
    </div>
  );
}
