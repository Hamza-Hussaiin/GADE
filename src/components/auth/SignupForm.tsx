"use client";

import { useActionState } from "react";
import PasswordInput from "@/components/auth/PasswordInput";
import { signupAction, type AuthFormState } from "@/app/actions/auth";
import {
  buttonClass,
  formErrorClass,
  inputClass,
  labelClass,
} from "@/components/forms";

export default function SignupForm() {
  const [state, formAction, pending] = useActionState<
    AuthFormState,
    FormData
  >(signupAction, {});

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.error ? (
        <p role="alert" className={formErrorClass}>
          {state.error}
        </p>
      ) : null}
      <div>
        <label htmlFor="signup-name" className={labelClass}>
          Full name
        </label>
        <input
          id="signup-name"
          name="name"
          type="text"
          autoComplete="name"
          required
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="signup-email" className={labelClass}>
          Email
        </label>
        <input
          id="signup-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className={inputClass}
          placeholder="you@example.com"
        />
      </div>
      <div>
        <label htmlFor="signup-mobile" className={labelClass}>
          Mobile number
        </label>
        <input
          id="signup-mobile"
          name="mobile"
          type="tel"
          autoComplete="tel"
          required
          className={inputClass}
          placeholder="0300 1234567"
        />
      </div>
      <div>
        <label htmlFor="signup-password" className={labelClass}>
          Password
        </label>
        <PasswordInput
          id="signup-password"
          name="password"
          autoComplete="new-password"
          required
          minLength={10}
          aria-describedby="signup-password-hint"
          className={inputClass}
        />
        <p id="signup-password-hint" className="mt-1 text-xs text-medium-grey">
          At least 10 characters.
        </p>
      </div>
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}
