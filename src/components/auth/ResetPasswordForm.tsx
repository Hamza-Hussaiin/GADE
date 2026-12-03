"use client";

import { useActionState } from "react";
import PasswordInput from "@/components/auth/PasswordInput";
import { resetPasswordAction, type AuthFormState } from "@/app/actions/auth";
import {
  buttonClass,
  formErrorClass,
  inputClass,
  labelClass,
} from "@/components/forms";

/** Reset password form (2026-11-29): the token from the emailed link
 * rides along as a hidden field. */
export default function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState<
    AuthFormState,
    FormData
  >(resetPasswordAction, {});

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      {state.error ? (
        <p role="alert" className={formErrorClass}>
          {state.error}
        </p>
      ) : null}
      <div>
        <label htmlFor="reset-new" className={labelClass}>
          New password
        </label>
        <PasswordInput
          id="reset-new"
          name="newPassword"
          autoComplete="new-password"
          required
          className={inputClass}
        />
        <p className="mt-1.5 text-xs text-medium-grey">
          At least 10 characters.
        </p>
      </div>
      <div>
        <label htmlFor="reset-confirm" className={labelClass}>
          Confirm new password
        </label>
        <PasswordInput
          id="reset-confirm"
          name="confirmPassword"
          autoComplete="new-password"
          required
          className={inputClass}
        />
      </div>
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Saving…" : "Set new password"}
      </button>
    </form>
  );
}
