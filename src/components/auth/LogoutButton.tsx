import { logoutAction } from "@/app/actions/auth";
import { secondaryButtonClass } from "@/components/forms";

/**
 * Sign-out button: a plain form posting to the logout Server
 * Action. The compact variant fits the admin mobile top bar
 * without wrapping onto two lines.
 */
export default function LogoutButton({
  compact = false,
}: {
  compact?: boolean;
}) {
  return (
    <form action={logoutAction}>
      <button
        type="submit"
        className={
          compact
            ? "min-h-11 border border-white/40 px-4 py-2 text-[11px] font-semibold tracking-[0.18em] whitespace-nowrap text-white uppercase transition-colors duration-200 hover:bg-white hover:text-black"
            : secondaryButtonClass
        }
      >
        Sign out
      </button>
    </form>
  );
}
