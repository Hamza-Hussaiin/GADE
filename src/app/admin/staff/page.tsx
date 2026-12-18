import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { User } from "@prisma/client";
import { getCurrentUser } from "@/server/auth/session";
import {
  PERMISSIONS,
  hasPermission,
  resolvePermissions,
} from "@/server/auth/permissions";
import * as staffService from "@/server/services/staff";
import {
  badgeMutedClass,
  badgeOutlineClass,
  badgeSolidClass,
  buttonClass,
  cardClass,
  formErrorClass,
  headingClass,
  inputClass,
  labelClass,
  pageIntroClass,
  secondaryButtonClass,
  sectionTitleClass,
} from "@/components/forms";
import { PERMISSION_LABELS } from "@/lib/audit-format";
import SavedNotice from "@/components/SavedNotice";
import PasswordInput from "@/components/auth/PasswordInput";
import DeleteAccountButton from "@/components/admin/DeleteAccountButton";
import {
  createStaffAction,
  staffDeleteAction,
  staffPermissionsAction,
  staffStatusAction,
} from "./actions";

export const metadata: Metadata = {
  title: "Staff",
  description: "GADE staff accounts and permissions.",
};

export const dynamic = "force-dynamic";

function formatDateTime(value: Date | null): string {
  if (!value) return "Never";
  return value.toLocaleString("en-GB", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function PermissionCheckboxes({
  values,
}: {
  values: Record<string, boolean>;
}) {
  return (
    <fieldset>
      <legend className={labelClass}>Permissions</legend>
      <div className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {PERMISSIONS.map((permission) => (
          <label
            key={permission}
            className="flex items-start gap-2.5 border border-charcoal/10 px-3 py-2.5 text-sm text-charcoal transition-colors duration-200 hover:border-charcoal/35"
          >
            <input
              type="checkbox"
              name={`perm.${permission}`}
              defaultChecked={values[permission] ?? false}
              className="mt-0.5 h-4 w-4 shrink-0 accent-black"
            />
            <span>
              {PERMISSION_LABELS[permission] ?? permission}
              <span className="block text-xs text-medium-grey">{permission}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function StaffRow({
  member,
  actorId,
  canDelete,
}: {
  member: User;
  actorId: string;
  canDelete: boolean;
}) {
  const effective = resolvePermissions(member);
  const granted = PERMISSIONS.filter((permission) => effective[permission]);
  const isSelf = member.id === actorId;

  return (
    <article className={cardClass}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-black">{member.name}</h3>
        <p className="flex items-center gap-2">
          <span className={member.role === "super_admin" ? badgeSolidClass : badgeOutlineClass}>
            {member.role === "super_admin" ? "Super Admin" : "Staff"}
          </span>
          <span className={member.status === "active" ? badgeOutlineClass : badgeMutedClass}>
            {member.status}
          </span>
        </p>
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="inline font-medium text-black">Email: </dt>
          <dd className="inline">{member.email}</dd>
        </div>
        <div>
          <dt className="inline font-medium text-black">Last login: </dt>
          <dd className="inline">{formatDateTime(member.lastLoginAt)}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="inline font-medium text-black">Permissions: </dt>
          <dd className="inline">
            {member.role === "super_admin"
              ? "All (Super Admin)"
              : granted.length > 0
                ? granted.map((permission) => PERMISSION_LABELS[permission] ?? permission).join(", ")
                : "None"}
          </dd>
        </div>
      </dl>

      {member.role === "staff" ? (
        <div className="mt-5 flex flex-col gap-6 border-t border-charcoal/10 pt-5 lg:flex-row">
          <form action={staffPermissionsAction} className="flex-1">
            <input type="hidden" name="userId" value={member.id} />
            <PermissionCheckboxes values={effective} />
            <button type="submit" className={`${secondaryButtonClass} mt-3`}>
              Save permissions
            </button>
          </form>

          {!isSelf ? (
            <div className="shrink-0">
              <form action={staffStatusAction}>
                <input type="hidden" name="userId" value={member.id} />
                <p className={labelClass}>Account status</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {member.status !== "active" ? (
                    <button
                      type="submit"
                      name="status"
                      value="active"
                      className={secondaryButtonClass}
                    >
                      Activate
                    </button>
                  ) : null}
                  {member.status !== "suspended" ? (
                    <button
                      type="submit"
                      name="status"
                      value="suspended"
                      className={secondaryButtonClass}
                    >
                      Suspend
                    </button>
                  ) : null}
                  {member.status !== "deactivated" ? (
                    <button
                      type="submit"
                      name="status"
                      value="deactivated"
                      className={secondaryButtonClass}
                    >
                      Deactivate
                    </button>
                  ) : null}
                </div>
                <p className="mt-2 max-w-56 text-xs text-medium-grey">
                  Suspending or deactivating signs the account out on its
                  next request.
                </p>
              </form>
              {canDelete ? (
                <DeleteAccountButton
                  userId={member.id}
                  email={member.email}
                  action={staffDeleteAction}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

/**
 * Staff management (M1, TRACK.md Super Admin flow step 4).
 * Guarded by `staff.manage` here and again in every action.
 */
export default async function AdminStaffPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const { notice, error } = await searchParams;

  if (!hasPermission(user, "staff.manage")) {
    return (
      <div>
        <h1 className={headingClass}>Staff</h1>
        <p className={`${formErrorClass} mt-6`} role="alert">
          You do not have permission to manage staff (staff.manage).
        </p>
      </div>
    );
  }

  const members = await staffService.listStaff();
  const defaults = resolvePermissions({ role: "staff", status: "active", permissions: null });

  return (
    <div>
      <h1 className={headingClass}>Staff</h1>
      <p className={pageIntroClass}>
        Create staff accounts, set their permission flags, suspend or
        reactivate accounts, and permanently delete accounts. Every
        change is written to the audit log.
      </p>

      {notice ? <SavedNotice text={notice} className="mt-6" /> : null}
      {error ? (
        <p className={`${formErrorClass} mt-6`} role="alert">
          {error}
        </p>
      ) : null}

      <section className={`${cardClass} mt-8`} aria-label="Create staff account">
        <h2 className={sectionTitleClass}>Create staff account</h2>
        <form action={createStaffAction} className="mt-4 flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="staff-name" className={labelClass}>
                Full name
              </label>
              <input id="staff-name" name="name" required className={inputClass} />
            </div>
            <div>
              <label htmlFor="staff-email" className={labelClass}>
                Email
              </label>
              <input
                id="staff-email"
                name="email"
                type="email"
                required
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="staff-password" className={labelClass}>
                Initial password
              </label>
              <PasswordInput
                id="staff-password"
                name="password"
                required
                minLength={10}
                autoComplete="new-password"
                className={inputClass}
              />
              <p className="mt-1 text-xs text-medium-grey">
                At least 10 characters. The staff member must change it on
                first login.
              </p>
            </div>
          </div>
          <PermissionCheckboxes values={defaults} />
          <div>
            <button type="submit" className={buttonClass}>
              Create staff account
            </button>
          </div>
        </form>
      </section>

      <section className="mt-8 flex flex-col gap-4" aria-label="Staff accounts">
        <h2 className={sectionTitleClass}>
          Accounts ({members.length})
        </h2>
        {members.length === 0 ? (
          <p className={`${cardClass} text-sm`}>
            No staff accounts found. When a database is connected, staff
            and Super Admin accounts will be listed here.
          </p>
        ) : (
          members.map((member) => (
            <StaffRow
              key={member.id}
              member={member}
              actorId={user.id}
              canDelete={user.role === "super_admin"}
            />
          ))
        )}
      </section>
    </div>
  );
}
