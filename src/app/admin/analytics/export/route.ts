import { getCurrentUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import {
  getOrdersForExport,
  ordersToCsv,
  type AnalyticsRangeKey,
} from "@/server/services/analytics";

export const dynamic = "force-dynamic";

/**
 * Orders CSV export (FR-ADM-5, final slice). Super Admin only, same
 * gate as the analytics page; times in the file are Asia/Karachi.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "super_admin" || !hasPermission(user, "analytics.view")) {
    return new Response("Forbidden", { status: 403 });
  }
  const rangeParam = new URL(request.url).searchParams.get("range");
  const range: AnalyticsRangeKey =
    rangeParam === "7d" || rangeParam === "month" ? rangeParam : "30d";
  const orders = await getOrdersForExport(range);
  const csv = ordersToCsv(orders);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="gade-orders-${range}.csv"`,
    },
  });
}
