"use client";

import { useState } from "react";
import { buttonClass, secondaryButtonClass } from "@/components/forms";

/**
 * Permanently delete an account, with an inline two step confirm
 * (owner request, 2026-12-08). Deletion cannot be undone, so the
 * first click only reveals the warning and the Confirm delete /
 * Cancel pair; the form (and the server action behind it) is only
 * submitted by the second click. Rendered by the Staff and
 * Customers pages for Super Admin viewers only — the service
 * enforces the same rules again server-side.
 */
export default function DeleteAccountButton({
  userId,
  email,
  action,
}: {
  userId: string;
  email: string;
  action: (formData: FormData) => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <div className="mt-4">
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={secondaryButtonClass}
        >
          Delete account
        </button>
      </div>
    );
  }

  return (
    <div className="mt-4 border border-black bg-white p-4">
      <p className="text-sm text-charcoal">
        This permanently deletes the account for {email} and frees its
        email. It cannot be undone.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <form action={action}>
          <input type="hidden" name="userId" value={userId} />
          <button type="submit" className={buttonClass}>
            Confirm delete
          </button>
        </form>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className={secondaryButtonClass}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
