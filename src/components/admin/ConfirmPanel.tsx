import type { ReactNode } from "react";
import { AlertIcon } from "@/components/icons";

/**
 * Shared confirmation panel (admin polish, 2026-12-19). Replaces the
 * plain bordered boxes that looked like overwritten text: a proper
 * visual panel with a warning header strip, the record name set
 * prominently, and the safe and destructive actions clearly
 * separated in the footer. Presentational only, so server pages
 * (review deletion) and client buttons (account deletion, order
 * status) share the exact same look. Monochrome palette only,
 * 200 ms settle animation, reduced motion safe through globals.
 */
export default function ConfirmPanel({
  title,
  subject,
  children,
  actions,
  role = "alertdialog",
  ariaLabel,
}: {
  title: string;
  /** The record being acted on, shown large so there is no doubt. */
  subject?: string;
  children: ReactNode;
  actions: ReactNode;
  role?: "alertdialog" | "dialog";
  ariaLabel: string;
}) {
  return (
    <div
      role={role}
      aria-label={ariaLabel}
      className="panel-in border-2 border-black bg-white"
    >
      <div className="flex items-center gap-2.5 bg-black px-4 py-2.5 text-white sm:px-5">
        <AlertIcon className="h-5 w-5 shrink-0" />
        <p className="text-xs font-bold tracking-[0.18em] uppercase">
          {title}
        </p>
      </div>
      <div className="px-4 py-4 sm:px-5">
        {subject ? (
          <p className="text-base font-bold break-words text-black">
            {subject}
          </p>
        ) : null}
        <div className="mt-1 text-sm leading-relaxed text-charcoal">
          {children}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-charcoal/15 bg-light-grey/60 px-4 py-3.5 sm:px-5">
        {actions}
      </div>
    </div>
  );
}
