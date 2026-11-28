/**
 * Where an account lands after login (M1): a forced password change
 * comes first; staff and Super Admin go to /admin; customers to
 * /account. Pure — shared by the login action and the auth pages.
 */
export function postLoginPath(user: {
  role: string;
  mustChangePassword: boolean;
}): string {
  if (user.mustChangePassword) {
    return "/change-password";
  }
  return user.role === "customer" ? "/account" : "/admin";
}
