"use client";

import { useEffect, useRef, useState } from "react";
import { buttonClass, secondaryButtonClass } from "@/components/forms";
import ConfirmPanel from "@/components/admin/ConfirmPanel";
import { TrashIcon } from "@/components/icons";

/**
 * Permanently delete an account, with an inline two step confirm
 * (owner request, 2026-12-08; panel redesign 2026-12-19). Deletion
 * cannot be undone, so the first click only reveals the warning
 * panel; the form (and the server action behind it) is only
 * submitted by the second click. Cancel receives focus when the
 * panel opens and Escape cancels, so a stray Enter can never
 * delete. Rendered by the Staff and Customers pages for Super
 * Admin viewers only; the service enforces the same rules again
 * server-side.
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
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (confirming) {
      cancelRef.current?.focus();
    }
  }, [confirming]);

  if (!confirming) {
    return (
      <div className="mt-4">
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={secondaryButtonClass}
        >
          <span className="inline-flex items-center gap-2">
            <TrashIcon className="h-4 w-4" />
            Delete account
          </span>
        </button>
      </div>
    );
  }

  return (
    <div
      className="mt-4"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setConfirming(false);
        }
      }}
    >
      <ConfirmPanel
        title="Delete this account?"
        subject={email}
        ariaLabel={`Confirm deletion of account ${email}`}
        actions={
          <>
            <button
              ref={cancelRef}
              type="button"
              onClick={() => setConfirming(false)}
              className={secondaryButtonClass}
            >
              Cancel
            </button>
            <form action={action}>
              <input type="hidden" name="userId" value={userId} />
              <button type="submit" className={buttonClass}>
                Confirm delete
              </button>
            </form>
          </>
        }
      >
        <p>
          This permanently deletes the account and frees its email to
          register again. It cannot be undone.
        </p>
      </ConfirmPanel>
    </div>
  );
}
