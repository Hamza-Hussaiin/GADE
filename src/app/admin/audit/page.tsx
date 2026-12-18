import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import {
  listAuditEntries,
  resolveAuditEntityLabels,
  type AuditLogRow,
} from "@/server/auth/audit";
import {
  auditActionLabel,
  auditEntityLabel,
  describeAuditChange,
} from "@/lib/audit-format";
import {
  emptyStateClass,
  formErrorClass,
  headingClass,
  pageIntroClass,
  tableClass,
  tableHeadRowClass,
  tableRowClass,
  tableWrapClass,
  tdClass,
  thClass,
} from "@/components/forms";

export const metadata: Metadata = {
  title: "Audit log",
  description: "GADE audit log · Who changed what, when.",
};

export const dynamic = "force-dynamic";

function formatDateTime(value: Date): string {
  return value.toLocaleString("en-GB", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function shortId(id: string): string {
  return id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

function ChangeLines({ entry }: { entry: AuditLogRow }) {
  const lines = describeAuditChange(entry);
  return (
    <ul className="space-y-1">
      {lines.map((line, index) => (
        <li key={index} className="leading-relaxed break-words">
          {line}
        </li>
      ))}
    </ul>
  );
}

function EntityCell({
  entry,
  label,
}: {
  entry: AuditLogRow;
  label: string | undefined;
}) {
  return (
    <>
      <span className="font-medium text-black">
        {auditEntityLabel(entry.entity)}
      </span>
      {label ? (
        <span className="block text-xs break-words text-medium-grey">
          {label}
        </span>
      ) : entry.entityId ? (
        <span className="block text-xs break-words text-medium-grey">
          {shortId(entry.entityId)}
        </span>
      ) : null}
    </>
  );
}

/**
 * Audit log viewer (M1, readable redesign 2026-12-19). Super Admin
 * only and never delegable: requires the super_admin role AND the
 * `audit.view` permission. Changes render as plain lines through
 * describeAuditChange, never raw JSON, and entities show readable
 * names where the record still exists.
 */
export default async function AdminAuditPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  if (user.role !== "super_admin" || !hasPermission(user, "audit.view")) {
    return (
      <div>
        <h1 className={headingClass}>Audit log</h1>
        <p className={`${formErrorClass} mt-6`} role="alert">
          The audit log is available to the Super Admin only.
        </p>
      </div>
    );
  }

  const entries = await listAuditEntries(100);
  const labels = await resolveAuditEntityLabels(entries);
  const labelFor = (entry: AuditLogRow) =>
    entry.entityId
      ? labels.get(`${entry.entity}:${entry.entityId}`)
      : undefined;

  return (
    <div>
      <h1 className={headingClass}>Audit log</h1>
      <p className={pageIntroClass}>
        The latest {entries.length} recorded changes across orders,
        products, staff, brand and settings, written in plain words.
      </p>

      {entries.length === 0 ? (
        <p className={`${emptyStateClass} mt-8`}>
          No audit entries yet. Every sensitive change will be recorded
          here.
        </p>
      ) : (
        <>
          {/* Phone: stacked cards, nothing squeezes or wraps mid word. */}
          <ul className="mt-8 space-y-3 md:hidden">
            {entries.map((entry) => (
              <li
                key={entry.id}
                className="border border-charcoal/15 bg-white p-4"
              >
                <p className="font-semibold text-black">
                  {auditActionLabel(entry.action)}
                </p>
                <p className="mt-1 text-xs text-medium-grey">
                  {formatDateTime(entry.createdAt)} ·{" "}
                  {entry.actorEmail ?? "System"}
                </p>
                <p className="mt-2 text-sm">
                  <EntityCell entry={entry} label={labelFor(entry)} />
                </p>
                <div className="mt-3 border-t border-charcoal/10 pt-3 text-sm text-charcoal">
                  <ChangeLines entry={entry} />
                </div>
              </li>
            ))}
          </ul>

          {/* Desktop: table with comfortable columns. */}
          <div className={`${tableWrapClass} mt-8 hidden md:block`}>
            <table className={`${tableClass} min-w-[900px]`}>
              <thead>
                <tr className={tableHeadRowClass}>
                  <th className={thClass}>When</th>
                  <th className={thClass}>Who</th>
                  <th className={thClass}>What happened</th>
                  <th className={thClass}>Record</th>
                  <th className={thClass}>Change</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id} className={tableRowClass}>
                    <td className={`${tdClass} whitespace-nowrap text-charcoal`}>
                      {formatDateTime(entry.createdAt)}
                    </td>
                    <td className={`${tdClass} min-w-44 break-words text-charcoal`}>
                      {entry.actorEmail ?? "System"}
                    </td>
                    <td className={tdClass}>
                      <span className="font-semibold text-black">
                        {auditActionLabel(entry.action)}
                      </span>
                      <span className="block text-xs text-medium-grey">
                        {entry.action}
                      </span>
                    </td>
                    <td className={tdClass}>
                      <EntityCell entry={entry} label={labelFor(entry)} />
                    </td>
                    <td className={`${tdClass} min-w-56 text-charcoal`}>
                      <ChangeLines entry={entry} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
