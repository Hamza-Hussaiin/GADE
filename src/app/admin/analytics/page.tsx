import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import {
  ANALYTICS_RANGES,
  getAnalytics,
  type AnalyticsRangeKey,
  type GrowthFigure,
} from "@/server/services/analytics";
import { formatPKR } from "@/lib/money";
import { ORDER_STATUS_LABELS, type OrderStatusValue } from "@/lib/order-machine";
import { formErrorClass, headingClass,
  pageIntroClass,
} from "@/components/forms";

export const metadata: Metadata = {
  title: "Analytics · GADE Admin",
  description: "Sales analytics, Super Admin only.",
};

export const dynamic = "force-dynamic";

function Definition({ children }: { children: string }) {
  return <p className="mt-1.5 text-xs leading-5 text-medium-grey">{children}</p>;
}

function GrowthCard({
  title,
  figure,
  definition,
}: {
  title: string;
  figure: GrowthFigure;
  definition: string;
}) {
  return (
    <article className="border border-charcoal/15 bg-white p-5">
      <h3 className="text-[11px] font-semibold tracking-[0.22em] text-medium-grey uppercase">
        {title}
      </h3>
      <p className="mt-2 text-2xl font-extrabold text-black">
        {formatPKR(figure.currentPaisa)}
      </p>
      <p className="mt-1 text-sm text-charcoal">
        {figure.percent === null
          ? `Previous span: ${formatPKR(figure.previousPaisa)} (no comparison base)`
          : `${figure.percent >= 0 ? "Up" : "Down"} ${Math.abs(figure.percent).toFixed(1)}% vs ${formatPKR(figure.previousPaisa)} in the previous span`}
      </p>
      <Definition>{definition}</Definition>
    </article>
  );
}

/**
 * Analytics (FR-ADM-4, FR-ADM-5, PRD section 7). Super Admin only.
 * Every figure carries its definition; all times are Asia/Karachi.
 */
export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "super_admin" || !hasPermission(user, "analytics.view")) {
    return (
      <div>
        <h1 className={headingClass}>Analytics</h1>
        <p className={`${formErrorClass} mt-6`} role="alert">
          Analytics is Super Admin only.
        </p>
      </div>
    );
  }
  const { range: rangeParam } = await searchParams;
  const range: AnalyticsRangeKey =
    rangeParam === "7d" || rangeParam === "month" ? rangeParam : "30d";
  const analytics = await getAnalytics(range);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className={headingClass}>Analytics</h1>
          <p className={pageIntroClass}>
            All times are Asia/Karachi. Definitions follow the PRD and
            are printed under every figure.
          </p>
        </div>
        <a
          href={`/admin/analytics/export?range=${range}`}
          className="border border-black px-4 py-2.5 text-[11px] font-semibold tracking-[0.14em] text-black uppercase transition-colors duration-200 hover:bg-black hover:text-white"
        >
          Export orders CSV
        </a>
      </div>

      <nav aria-label="Date range" className="mt-6 flex flex-wrap gap-2">
        {ANALYTICS_RANGES.map((option) => (
          <Link
            key={option.key}
            href={`/admin/analytics?range=${option.key}`}
            aria-current={range === option.key ? "page" : undefined}
            className={
              range === option.key
                ? "bg-black px-4 py-2 text-[11px] font-semibold tracking-[0.14em] text-white uppercase"
                : "border border-charcoal/30 px-4 py-2 text-[11px] font-semibold tracking-[0.14em] text-charcoal uppercase transition-colors duration-200 hover:border-black hover:text-black"
            }
          >
            {option.label}
          </Link>
        ))}
      </nav>

      {!analytics ? (
        <p className="mt-8 border border-charcoal/15 bg-white p-5 text-sm text-charcoal">
          Analytics needs the database. Once orders exist, the figures
          will appear here.
        </p>
      ) : (
        <>
          <section aria-label="Key figures" className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className="border border-charcoal/15 bg-white p-5">
              <h3 className="text-[11px] font-semibold tracking-[0.22em] text-medium-grey uppercase">
                Total orders
              </h3>
              <p className="mt-2 text-2xl font-extrabold text-black">
                {analytics.totalOrders}
              </p>
              <Definition>
                Orders placed in the period, all statuses included.
              </Definition>
            </article>
            <article className="border border-charcoal/15 bg-white p-5">
              <h3 className="text-[11px] font-semibold tracking-[0.22em] text-medium-grey uppercase">
                Total sales revenue
              </h3>
              <p className="mt-2 text-2xl font-extrabold text-black">
                {formatPKR(analytics.salesRevenuePaisa)}
              </p>
              <Definition>
                Order totals for orders not canceled, minus refunds.
                Fully refunded orders subtract their full total.
              </Definition>
            </article>
            <article className="border border-charcoal/15 bg-white p-5">
              <h3 className="text-[11px] font-semibold tracking-[0.22em] text-medium-grey uppercase">
                Delivered revenue
              </h3>
              <p className="mt-2 text-2xl font-extrabold text-black">
                {formatPKR(analytics.deliveredRevenuePaisa)}
              </p>
              <Definition>
                Order totals for orders in the Delivered status.
              </Definition>
            </article>
            <article className="border border-charcoal/15 bg-white p-5">
              <h3 className="text-[11px] font-semibold tracking-[0.22em] text-medium-grey uppercase">
                Average order value
              </h3>
              <p className="mt-2 text-2xl font-extrabold text-black">
                {formatPKR(analytics.averageOrderValuePaisa)}
              </p>
              <Definition>
                Total sales revenue divided by the number of non
                canceled orders.
              </Definition>
            </article>
          </section>

          <section aria-label="Growth" className="mt-4 grid gap-4 sm:grid-cols-2">
            <GrowthCard
              title="Growth vs last week"
              figure={analytics.weekGrowth}
              definition="Sales revenue this week to date (from Monday, Asia/Karachi) versus the same span of last week."
            />
            <GrowthCard
              title="Growth vs last month"
              figure={analytics.monthGrowth}
              definition="Sales revenue this month to date versus the same span of last month."
            />
          </section>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <section aria-label="Orders by status" className="border border-charcoal/15 bg-white p-5">
              <h3 className="text-[11px] font-semibold tracking-[0.22em] text-medium-grey uppercase">
                Orders by status
              </h3>
              {analytics.statusBreakdown.length === 0 ? (
                <p className="mt-3 text-sm text-medium-grey">No orders in this period.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {analytics.statusBreakdown.map((row) => (
                    <li key={row.status} className="flex items-center justify-between text-sm">
                      <span className="text-charcoal">
                        {ORDER_STATUS_LABELS[row.status as OrderStatusValue] ?? row.status}
                      </span>
                      <span className="font-semibold text-black">{row.count}</span>
                    </li>
                  ))}
                </ul>
              )}
              <Definition>Breakdown of the Total Orders figure above.</Definition>
            </section>

            <section aria-label="Top products by units" className="border border-charcoal/15 bg-white p-5">
              <h3 className="text-[11px] font-semibold tracking-[0.22em] text-medium-grey uppercase">
                Top products by units
              </h3>
              {analytics.topByUnits.length === 0 ? (
                <p className="mt-3 text-sm text-medium-grey">No sales in this period.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {analytics.topByUnits.map((product) => (
                    <li key={product.name} className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-charcoal">{product.name}</span>
                      <span className="font-semibold text-black">{product.units} sold</span>
                    </li>
                  ))}
                </ul>
              )}
              <Definition>Units sold in non canceled orders in the period.</Definition>
            </section>

            <section aria-label="Top products by revenue" className="border border-charcoal/15 bg-white p-5">
              <h3 className="text-[11px] font-semibold tracking-[0.22em] text-medium-grey uppercase">
                Top products by revenue
              </h3>
              {analytics.topByRevenue.length === 0 ? (
                <p className="mt-3 text-sm text-medium-grey">No sales in this period.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {analytics.topByRevenue.map((product) => (
                    <li key={product.name} className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-charcoal">{product.name}</span>
                      <span className="font-semibold text-black">
                        {formatPKR(product.revenuePaisa)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <Definition>Line revenue in non canceled orders in the period.</Definition>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
