import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { User } from "@prisma/client";
import { getCurrentUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import * as staffService from "@/server/services/staff";
import {
  cardClass,
  formErrorClass,
  headingClass,
  labelClass,
  sectionTitleClass,
  pageIntroClass,
  badgeMutedClass,
  badgeOutlineClass,
} from "@/components/forms";
import SavedNotice from "@/components/SavedNotice";
import DeleteAccountButton from "@/components/admin/DeleteAccountButton";
import { customerDeleteAction } from "./actions";

export const metadata: Metadata = {
  title: "Customers",
  description: "GADE customer accounts.",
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

function CustomerRow({
  customer,
  canDelete,
}: {
  customer: User;
  canDelete: boolean;
}) {
  return (
    <article className={cardClass}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-black">{customer.name}</h3>
        <p className="flex items-center gap-2">
          <span className={badgeOutlineClass}>Customer</span>
          <span className={customer.status === "active" ? badgeOutlineClass : badgeMutedClass}>
            {customer.status}
          </span>
        </p>
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="inline font-medium text-black">Email: </dt>
          <dd className="inline">{customer.email}</dd>
        </div>
        <div>
          <dt className="inline font-medium text-black">Last login: </dt>
          <dd className="inline">{formatDateTime(customer.lastLoginAt)}</dd>
        </div>
      </dl>

      {canDelete ? (
        <div className="mt-5 border-t border-charcoal/10 pt-5">
          <p className={labelClass}>Account deletion</p>
          <DeleteAccountButton
            userId={customer.id}
            email={customer.email}
            action={customerDeleteAction}
          />
          <p className="mt-2 text-xs text-medium-grey">
            Only possible when the account has no orders. The audit log
            keeps a record of every deletion.
          </p>
        </div>
      ) : null}
    </article>
  );
}

/**
 * Customer accounts (owner request, 2026-12-08). Viewing the list is
 * guarded by `staff.manage`, like the Staff page; the permanent
 * Delete account control is rendered for Super Admin viewers only,
 * and the service enforces the same rule again server-side.
 */
export default async function AdminCustomersPage({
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
        <h1 className={headingClass}>Customers</h1>
        <p className={`${formErrorClass} mt-6`} role="alert">
          You do not have permission to manage customers (staff.manage).
        </p>
      </div>
    );
  }

  const customers = await staffService.listCustomers();

  return (
    <div>
      <h1 className={headingClass}>Customers</h1>
      <p className={pageIntroClass}>
        Customer accounts registered on the store. A Super Admin can
        permanently delete an account that has no orders, which frees
        its email to register again. Every deletion is written to the
        audit log.
      </p>

      {notice ? <SavedNotice text={notice} className="mt-6" /> : null}
      {error ? (
        <p className={`${formErrorClass} mt-6`} role="alert">
          {error}
        </p>
      ) : null}

      <section className="mt-8 flex flex-col gap-4" aria-label="Customer accounts">
        <h2 className={sectionTitleClass}>
          Customers ({customers.length})
        </h2>
        {customers.length === 0 ? (
          <p className={`${cardClass} text-sm`}>
            No customer accounts found. When a database is connected,
            registered customers will be listed here.
          </p>
        ) : (
          customers.map((customer) => (
            <CustomerRow
              key={customer.id}
              customer={customer}
              canDelete={user.role === "super_admin"}
            />
          ))
        )}
      </section>
    </div>
  );
}
