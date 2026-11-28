"use client";

import { useActionState } from "react";
import { forgotPasswordAction, type AuthFormState } from "@/app/actions/auth";
import {
  buttonClass,
  formErrorClass,
  inputClass,
  labelClass,
} from "@/components/forms";

/** Forgot password request form (2026-11-29): email in, reset link out. */
export default function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState<
    AuthFormState,
    FormData
  >(forgotPasswordAction, {});

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.error ? (
        <p role="alert" className={formErrorClass}>
          {state.error}
        </p>
      ) : null}
      <div>
        <label htmlFor="forgot-email" className={labelClass}>
          Email
        </label>
        <input
          id="forgot-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className={inputClass}
          placeholder="you@example.com"
        />
      </div>
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Sending…" : "Email me a reset link"}
      </button>
    </form>
  );
}
