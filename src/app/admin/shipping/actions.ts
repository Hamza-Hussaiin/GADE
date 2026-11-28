"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { AuthError, requirePermission } from "@/server/auth/permissions";
import * as orders from "@/server/services/orders";
import { parseRupeesToPaisa } from "@/lib/money";

/** Shipping zones + checkout settings (FR-CHK-2, FR-CHK-4). */
function guard(error: unknown): { ok: boolean; error?: string } {
  return {
    ok: false,
    error: error instanceof AuthError ? error.message : "Something went wrong.",
  };
}

export async function saveZoneAction(input: {
  id?: string;
  name: string;
  matchType: "city" | "province" | "all";
  matchValue: string;
  feeRupees: string;
  isActive: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    requirePermission(user, "settings.manage");
    const feePaisa = parseRupeesToPaisa(input.feeRupees);
    if (feePaisa === null || feePaisa < 0) throw new AuthError("VALIDATION", "Enter a valid delivery fee.");
    if (!input.name.trim()) throw new AuthError("VALIDATION", "Give the zone a name.");
    if (input.matchType !== "all" && !input.matchValue.trim())
      throw new AuthError("VALIDATION", "Enter the city or province this zone matches.");
    await orders.saveZone(user.id, {
      id: input.id,
      name: input.name,
      matchType: input.matchType,
      matchValue: input.matchValue || null,
      feePaisa,
      isActive: input.isActive,
    });
    revalidatePath("/admin/shipping");
    return { ok: true };
  } catch (error) {
    return guard(error);
  }
}

export async function deleteZoneAction(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    requirePermission(user, "settings.manage");
    await orders.deleteZone(user.id, id);
    revalidatePath("/admin/shipping");
    return { ok: true };
  } catch (error) {
    return guard(error);
  }
}

export async function saveCheckoutSettingsAction(input: {
  allowGuestCheckout: boolean;
  codEnabled: boolean;
  codFeeRupees: string;
  freeThresholdRupees: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    requirePermission(user, "settings.manage");
    const codFeePaisa = input.codFeeRupees.trim() === "" ? 0 : parseRupeesToPaisa(input.codFeeRupees);
    if (codFeePaisa === null || codFeePaisa < 0) throw new AuthError("VALIDATION", "Enter a valid COD fee.");
    const threshold =
      input.freeThresholdRupees.trim() === "" ? null : parseRupeesToPaisa(input.freeThresholdRupees);
    if (threshold !== null && threshold < 0) throw new AuthError("VALIDATION", "Enter a valid free-delivery threshold.");
    await orders.updateCheckoutSettings(user.id, {
      allowGuestCheckout: input.allowGuestCheckout,
      codEnabled: input.codEnabled,
      codFeePaisa,
      freeDeliveryThresholdPaisa: threshold,
    });
    revalidatePath("/admin/shipping");
    return { ok: true };
  } catch (error) {
    return guard(error);
  }
}
