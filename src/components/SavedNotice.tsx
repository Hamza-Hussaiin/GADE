import { noticeClass } from "@/components/forms";
import { CheckIcon } from "@/components/icons";

/**
 * The admin success notice with a small "saved" animation (owner
 * request, 2026-12-03): the banner fades and settles in while a
 * black check badge pops beside the text. Pure CSS on mount, so it
 * plays once after the save redirect lands; transform and opacity
 * only (palette-safe), and nothing moves for reduced-motion users.
 * Used wherever an admin page reports a successful save.
 */
export default function SavedNotice({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  return (
    <div
      className={`${noticeClass} saved-notice flex items-center gap-3 ${className}`}
      role="status"
    >
      <span
        className="saved-notice-badge flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black text-white"
        aria-hidden="true"
      >
        <CheckIcon className="h-3.5 w-3.5" />
      </span>
      <span>{text}</span>
      <style>{`
        .saved-notice { animation: saved-notice-in 220ms ease-out both; }
        .saved-notice-badge { animation: saved-notice-pop 300ms cubic-bezier(0.2, 0.9, 0.3, 1.35) 70ms both; }
        @keyframes saved-notice-in {
          from { opacity: 0; transform: translateY(-4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes saved-notice-pop {
          0% { opacity: 0; transform: scale(0.4); }
          70% { opacity: 1; transform: scale(1.12); }
          100% { opacity: 1; transform: scale(1); }
        }
        @media (prefers-reduced-motion: reduce) {
          .saved-notice, .saved-notice-badge { animation: none; }
        }
      `}</style>
    </div>
  );
}
