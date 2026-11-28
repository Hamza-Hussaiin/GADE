import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import { listAuditEntries } from "@/server/auth/audit";
import {
  cardClass,
  formErrorClass,
  headingClass,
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

function shortJson(value: unknown): string {
  if (value === null || value === undefined) return "None";
  const text = JSON.stringify(value);
  return text.length > 160 ? `${text.slice(0, 160)}…` : text;
}

/**
 * Audit log viewer (M1). Super Admin only and never delegable
 * (TRACK.md Super Admin flow step 8): requires the super_admin role
 * AND the `audit.view` permission.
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

  return (
    <div>
      <h1 className={headingClass}>Audit log</h1>
      <p className="mt-2 text-sm text-medium-grey">
        The latest {entries.length} recorded changes: brand, staff,
        permissions and settings, with the old and new values.
      </p>

      {entries.length === 0 ? (
        <p className={`${cardClass} mt-8 text-sm`}>
          No audit entries yet. When a database is connected, every
          sensitive change will be recorded here.
        </p>
      ) : (
        <div className="mt-8 overflow-x-auto border border-charcoal/20 bg-white">
          <table className="w-full min-w-3xl text-left text-sm">
            <thead>
              <tr className="border-b border-charcoal/20 text-xs tracking-wide text-black uppercase">
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">Actor</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Entity</th>
                <th className="px-4 py-3 font-medium">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal/10">
              {entries.map((entry) => (
                <tr key={entry.id} className="align-top">
                  <td className="px-4 py-3 whitespace-nowrap">
                    {formatDateTime(entry.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    {entry.actorEmail ?? entry.actorId ?? "System"}
                  </td>
                  <td className="px-4 py-3 font-medium text-black">
                    {entry.action}
                  </td>
                  <td className="px-4 py-3">
                    {entry.entity}
                    {entry.entityId ? (
                      <span className="block text-xs text-medium-grey">
                        {entry.entityId}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-xs break-all">
                    <span className="block">Old: {shortJson(entry.oldValue)}</span>
                    <span className="block">New: {shortJson(entry.newValue)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
