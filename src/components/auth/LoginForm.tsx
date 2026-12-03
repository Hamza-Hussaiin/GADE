"use client";

import { useActionState } from "react";
import PasswordInput from "@/components/auth/PasswordInput";
import Link from "next/link";
import { loginAction, type AuthFormState } from "@/app/actions/auth";
import {
  buttonClass,
  formErrorClass,
  inputClass,
  labelClass,
} from "@/components/forms";

export default function LoginForm() {
  const [state, formAction, pending] = useActionState<
    AuthFormState,
    FormData
  >(loginAction, {});

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.error ? (
        <p role="alert" className={formErrorClass}>
          {state.error}
        </p>
      ) : null}
      <div>
        <label htmlFor="login-email" className={labelClass}>
          Email
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className={inputClass}
          placeholder="you@example.com"
        />
      </div>
      <div>
        <label htmlFor="login-password" className={labelClass}>
          Password
        </label>
        <PasswordInput
          id="login-password"
          name="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
        <p className="mt-2 text-right text-sm">
          <Link
            href="/forgot-password"
            className="font-medium text-charcoal transition-colors duration-200 hover:text-black"
          >
            Forgot password?
          </Link>
        </p>
      </div>
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
