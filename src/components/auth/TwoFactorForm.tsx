"use client";

import { useActionState } from "react";
import { verifyTwoFactorAction, type AuthFormState } from "@/app/actions/auth";
import {
  buttonClass,
  formErrorClass,
  inputClass,
  labelClass,
} from "@/components/forms";

/** Second factor step of sign in (FR-AUTH-9): TOTP or recovery code. */
export default function TwoFactorForm() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(
    verifyTwoFactorAction,
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.error ? (
        <p role="alert" className={formErrorClass}>
          {state.error}
        </p>
      ) : null}
      <div>
        <label htmlFor="two-factor-code" className={labelClass}>
          Authentication code
        </label>
        <input
          id="two-factor-code"
          name="code"
          type="text"
          inputMode="text"
          autoComplete="one-time-code"
          autoFocus
          required
          className={inputClass}
          placeholder="6 digit code, or a recovery code"
        />
      </div>
      <p className="text-sm text-medium-grey">
        Open your authenticator app and enter the current 6 digit code.
        Lost the app? One of your recovery codes works here too, once each.
      </p>
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Checking..." : "Verify and sign in"}
      </button>
    </form>
  );
}
