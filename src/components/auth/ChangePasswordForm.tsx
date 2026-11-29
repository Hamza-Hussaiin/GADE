"use client";

import { useActionState } from "react";
import {
  changePasswordAction,
  type AuthFormState,
} from "@/app/actions/auth";
import {
  buttonClass,
  formErrorClass,
  inputClass,
  labelClass,
} from "@/components/forms";

export default function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState<
    AuthFormState,
    FormData
  >(changePasswordAction, {});

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.error ? (
        <p role="alert" className={formErrorClass}>
          {state.error}
        </p>
      ) : null}
      <div>
        <label htmlFor="cp-current" className={labelClass}>
          Current password
        </label>
        <input
          id="cp-current"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="cp-new" className={labelClass}>
          New password
        </label>
        <input
          id="cp-new"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          aria-describedby="cp-new-hint"
          className={inputClass}
        />
        <p id="cp-new-hint" className="mt-1 text-xs text-medium-grey">
          At least 10 characters, and different from your current password.
        </p>
      </div>
      <div>
        <label htmlFor="cp-confirm" className={labelClass}>
          Confirm new password
        </label>
        <input
          id="cp-confirm"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          className={inputClass}
        />
      </div>
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}
