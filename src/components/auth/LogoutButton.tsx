import { logoutAction } from "@/app/actions/auth";
import { secondaryButtonClass } from "@/components/forms";

/** Sign-out button: a plain form posting to the logout Server Action. */
export default function LogoutButton() {
  return (
    <form action={logoutAction}>
      <button type="submit" className={secondaryButtonClass}>
        Sign out
      </button>
    </form>
  );
}
