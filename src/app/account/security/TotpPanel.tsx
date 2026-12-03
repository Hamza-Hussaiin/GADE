"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  confirmTotpAction,
  disableTotpAction,
  startTotpAction,
  type TotpActionResult,
} from "./actions";
import { buttonClass, inputClass, labelClass, secondaryButtonClass } from "@/components/forms";
import PasswordInput from "@/components/auth/PasswordInput";

/**
 * Two factor management (FR-AUTH-9, final slice): enrol with an
 * authenticator app (secret shown for manual entry plus the otpauth
 * link), receive one time recovery codes, or turn it off with
 * password + code.
 */
export default function TotpPanel({
  enabled,
  pendingSecret,
  initialQrSvg,
}: {
  enabled: boolean;
  pendingSecret: string | null;
  initialQrSvg?: string | null;
}) {
  const router = useRouter();
  const [secret, setSecret] = useState<string | null>(pendingSecret);
  const [otpauthUrl, setOtpauthUrl] = useState<string | null>(null);
  const [qrSvg, setQrSvg] = useState<string | null>(initialQrSvg ?? null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [password, setPassword] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(
    action: () => Promise<TotpActionResult>,
  ): Promise<TotpActionResult> {
    setBusy(true);
    setError(null);
    const result = await action();
    setBusy(false);
    if (!result.ok) setError(result.error ?? "Something went wrong.");
    return result;
  }

  if (codes) {
    return (
      <div>
        <p className="text-sm leading-6 text-charcoal">
          Two factor authentication is on. Save these recovery codes
          somewhere safe. Each one signs you in once if you lose your
          authenticator app, and they are shown only now.
        </p>
        <ul className="mt-4 grid grid-cols-2 gap-2">
          {codes.map((recoveryCode) => (
            <li
              key={recoveryCode}
              className="bg-light-grey px-3 py-2 text-center font-mono text-sm font-semibold text-black"
            >
              {recoveryCode}
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={`${buttonClass} mt-5`}
          onClick={() => {
            setCodes(null);
            router.refresh();
          }}
        >
          I saved my codes
        </button>
      </div>
    );
  }

  if (enabled) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-6 text-charcoal">
          Two factor authentication is <strong>on</strong> for this
          account. Signing in asks for a code from your authenticator
          app after your password.
        </p>
        {error ? (
          <p role="alert" className="text-sm font-medium text-black">{error}</p>
        ) : null}
        <div>
          <label htmlFor="totp-disable-password" className={labelClass}>
            Current password
          </label>
          <PasswordInput
            id="totp-disable-password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="totp-disable-code" className={labelClass}>
            Authentication or recovery code
          </label>
          <input
            id="totp-disable-code"
            type="text"
            autoComplete="one-time-code"
            value={disableCode}
            onChange={(event) => setDisableCode(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <button
            type="button"
            disabled={busy}
            className={secondaryButtonClass}
            onClick={() =>
              void run(() => disableTotpAction(password, disableCode)).then(
                (result) => {
                  if (result.ok) router.refresh();
                },
              )
            }
          >
            Turn off two factor
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-6 text-charcoal">
        Add a second step to sign in: after your password, a 6 digit
        code from an authenticator app (Google Authenticator, Authy or
        1Password). Recommended for staff and admin accounts.
      </p>
      {error ? (
        <p role="alert" className="text-sm font-medium text-black">{error}</p>
      ) : null}
      {!secret ? (
        <div>
          <button
            type="button"
            disabled={busy}
            className={buttonClass}
            onClick={() =>
              void run(() => startTotpAction()).then((result) => {
                if (result.ok && result.secret) {
                  setSecret(result.secret);
                  setOtpauthUrl(result.otpauthUrl ?? null);
                  setQrSvg(result.qrSvg ?? null);
                }
              })
            }
          >
            Set up two factor
          </button>
        </div>
      ) : (
        <>
          <div>
            <p className={labelClass}>1. Scan this code with your authenticator app</p>
            {qrSvg ? (
              <div
                className="mt-2 inline-block bg-white p-2 ring-1 ring-light-grey [&>svg]:block"
                role="img"
                aria-label="QR code for two factor setup"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            ) : null}
            <p className="mt-3 text-xs text-medium-grey">
              Cannot scan? Enter this key manually:
            </p>
            <p className="mt-1 bg-light-grey px-3 py-2.5 font-mono text-sm font-semibold break-all text-black">
              {secret}
            </p>
            {otpauthUrl ? (
              <p className="mt-2 text-xs break-all text-medium-grey">{otpauthUrl}</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="totp-confirm-code" className={labelClass}>
              2. Enter the current code from the app
            </label>
            <input
              id="totp-confirm-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className={inputClass}
              placeholder="6 digit code"
            />
          </div>
          <div>
            <button
              type="button"
              disabled={busy}
              className={buttonClass}
              onClick={() =>
                void run(() => confirmTotpAction(code)).then((result) => {
                  if (result.ok && result.codes) {
                    setCodes(result.codes);
                  }
                })
              }
            >
              Confirm and turn on
            </button>
          </div>
        </>
      )}
    </div>
  );
}
