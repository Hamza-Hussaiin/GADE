"use server";

import { redirect } from "next/navigation";
import { AuthError } from "@/server/auth/permissions";
import { getCurrentUser } from "@/server/auth/session";
import {
  changePasswordSchema,
  firstIssue,
  loginSchema,
  signupSchema,
} from "@/server/auth/validation";
import * as authService from "@/server/services/auth";
import { postLoginPath } from "@/lib/post-login";

/**
 * Auth Server Actions (M1). Forms post here; validation failures and
 * auth errors come back as `{ error }` state for the form to display,
 * successes redirect. The redirect target after login follows the
 * account: forced password change first, then staff/super_admin to
 * /admin, customers to /account.
 */

export interface AuthFormState {
  error?: string;
}

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function loginAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: formValue(formData, "email"),
    password: formValue(formData, "password"),
  });
  if (!parsed.success) {
    return { error: firstIssue(parsed.error) };
  }

  let destination: string;
  try {
    const result = await authService.login(
      parsed.data.email,
      parsed.data.password,
    );
    destination = postLoginPath(result.user);
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: error.message };
    }
    throw error;
  }
  redirect(destination);
}

export async function signupAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = signupSchema.safeParse({
    name: formValue(formData, "name"),
    email: formValue(formData, "email"),
    mobile: formValue(formData, "mobile"),
    password: formValue(formData, "password"),
  });
  if (!parsed.success) {
    return { error: firstIssue(parsed.error) };
  }

  try {
    await authService.signupCustomer(parsed.data);
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: error.message };
    }
    throw error;
  }
  redirect("/login?notice=verification-sent");
}

export async function changePasswordAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const parsed = changePasswordSchema.safeParse({
    currentPassword: formValue(formData, "currentPassword"),
    newPassword: formValue(formData, "newPassword"),
    confirmPassword: formValue(formData, "confirmPassword"),
  });
  if (!parsed.success) {
    return { error: firstIssue(parsed.error) };
  }

  try {
    await authService.changePassword(
      user.id,
      parsed.data.currentPassword,
      parsed.data.newPassword,
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: error.message };
    }
    throw error;
  }
  redirect(user.role === "customer" ? "/account" : "/admin");
}

export async function logoutAction(): Promise<void> {
  await authService.logout();
  redirect("/login");
}
