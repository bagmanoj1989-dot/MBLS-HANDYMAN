"use client";

import { useActionState } from "react";
import { sendOtpAction, verifyOtpAction } from "@/app/actions/auth";
import { translate, type Locale } from "@/lib/i18n/dictionary";
import type { ActionResult } from "@/lib/validation";

export function OtpForm({
  locale,
  mode,
  next,
}: {
  locale: Locale;
  mode: "login" | "register";
  next?: string;
}) {
  const t = (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars);
  const [sendState, sendAction, sending] = useActionState<ActionResult | null, FormData>(sendOtpAction, null);
  const [verifyState, verifyAction, verifying] = useActionState<ActionResult | null, FormData>(verifyOtpAction, null);

  const phone = typeof sendState?.data?.phone === "string" ? (sendState.data.phone as string) : "";

  if (sendState?.ok && phone) {
    return (
      <div>
        <p className="alert alert-success" role="status">
          {sendState.message ?? t("auth.otpSent", { phone })}
        </p>

        <form action={verifyAction} className="mt-4">
          <input type="hidden" name="phone" value={phone} />
          {next ? <input type="hidden" name="next" value={next} /> : null}

          <label className="label" htmlFor="token">
            {t("auth.otpCode")}
          </label>
          <input
            id="token"
            name="token"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            className="input text-center text-xl tracking-[0.5em]"
            placeholder="••••••"
          />
          <p className="hint">{t("auth.otpSubtitle", { phone })}</p>

          {verifyState && !verifyState.ok ? (
            <p className="alert alert-danger mt-3" role="alert">
              {verifyState.error}
            </p>
          ) : null}

          <button type="submit" className="btn btn-primary btn-block mt-4" disabled={verifying}>
            {verifying ? t("common.loading") : t("auth.verifyOtp")}
          </button>
        </form>

        <form action={sendAction} className="mt-3">
          <input type="hidden" name="phone" value={phone} />
          <button type="submit" className="btn btn-ghost btn-sm w-full" disabled={sending}>
            {t("auth.resendOtp")}
          </button>
        </form>
      </div>
    );
  }

  return (
    <form action={sendAction}>
      {mode === "register" ? (
        <>
          <label className="label" htmlFor="fullName">
            {t("auth.fullName")}
          </label>
          <input id="fullName" name="fullName" className="input" autoComplete="name" required minLength={2} maxLength={80} />

          <label className="label mt-3" htmlFor="role">
            {t("auth.iAmA")}
          </label>
          <select id="role" name="role" className="select" defaultValue="customer">
            <option value="customer">{t("auth.roleCustomer")}</option>
            <option value="worker">{t("auth.roleWorker")}</option>
          </select>
        </>
      ) : null}

      <label className="label mt-3" htmlFor="phone">
        {t("common.phone")}
      </label>
      <input
        id="phone"
        name="phone"
        className="input"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="+8801712345678"
        required
      />
      <p className="hint">{t("auth.phoneHint")}</p>

      {next ? <input type="hidden" name="next" value={next} /> : null}

      {sendState && !sendState.ok ? (
        <p className="alert alert-danger mt-3" role="alert">
          {sendState.error}
        </p>
      ) : null}

      <button type="submit" className="btn btn-primary btn-block mt-4" disabled={sending}>
        {sending ? t("common.loading") : t("auth.sendOtp")}
      </button>

      {mode === "register" ? <p className="hint mt-3">{t("auth.terms")}</p> : null}
    </form>
  );
}
