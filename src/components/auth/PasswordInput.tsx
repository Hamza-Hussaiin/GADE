"use client";

import { useState, type InputHTMLAttributes } from "react";
import { inputClass } from "@/components/forms";
import { EyeIcon, EyeOffIcon } from "@/components/icons";

/**
 * Password field with a show/hide eye toggle (owner request,
 * 2026-12-03). A drop-in replacement for
 * `<input type="password">`: same name/id/validation attributes,
 * plus a small button inside the field's right edge that flips the
 * input between password and text. The button is type="button", so
 * it never submits the form, and it announces its state to
 * assistive technology.
 */
export default function PasswordInput(
  props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">,
) {
  const [visible, setVisible] = useState(false);
  const { className, ...rest } = props;
  return (
    <div className="relative">
      <input
        {...rest}
        type={visible ? "text" : "password"}
        className={`${className ?? inputClass} pr-11`}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        title={visible ? "Hide password" : "Show password"}
        className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-medium-grey transition-colors duration-200 hover:text-black"
      >
        {visible ? (
          <EyeOffIcon className="h-5 w-5" />
        ) : (
          <EyeIcon className="h-5 w-5" />
        )}
      </button>
    </div>
  );
}
