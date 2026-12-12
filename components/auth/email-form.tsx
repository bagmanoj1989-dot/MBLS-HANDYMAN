"use client";

import { useActionState } from "react";
import { signInEmailAction, signUpEmailAction } from "@/app/actions/auth";
import { translate, type Locale } from "@/lib/i18n/dictionary";
import type { ActionResult } from "@/lib/validation";

export function EmailForm({
  locale,
  mode,
  next,
}: {
  locale: Locale;
  mode: "login" | "register";
  next?: string;
}) {
  const t = (key: string) => translate(locale, key);
  const action = mode === "login" ? signInEmailAction : signUpEmailAction;
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(action, null);

  return (
    <form action={formAction}>
      {mode === "register" ? (
        <>
          <label className="label" htmlFor="email-fullName">
            {t("auth.fullName")}
          </label>
          <input
            id="email-fullName"
            name="fullName"
            className="input"
            autoComplete="name"
            required
            minLength={2}
            maxLength={80}
          />

          <label className="label mt-3" htmlFor="email-role">
            {t("auth.iAmA")}
          </label>
          <select id="email-role" name="role" className="select" defaultValue="customer">
            <option value="customer">{t("auth.roleCustomer")}</option>
            <option value="worker">{t("auth.roleWorker")}</option>
          </select>
        </>
      ) : null}

      <label className="label mt-3" htmlFor="email">
        {t("common.email")}
      </label>
      <input id="email" name="email" type="email" className="input" autoComplete="email" required />

      <label className="label mt-3" htmlFor="password">
        {t("common.password")}
      </label>
      <input
        id="password"
        name="password"
        type="password"
        className="input"
        autoComplete={mode === "login" ? "current-password" : "new-password"}
        required
        minLength={8}
      />
      {mode === "register" ? <p className="hint">{t("auth.passwordHint")}</p> : null}

      {next ? <input type="hidden" name="next" value={next} /> : null}

      {state && !state.ok ? (
        <p className="alert alert-danger mt-3" role="alert">
          {state.error}
        </p>
      ) : null}
      {state && state.ok && state.message ? (
        <p className="alert alert-success mt-3" role="status">
          {state.message}
        </p>
      ) : null}

      <button type="submit" className="btn btn-secondary btn-block mt-4" disabled={pending}>
        {pending ? t("common.loading") : mode === "login" ? t("auth.signInWithEmail") : t("auth.signUpWithEmail")}
      </button>
    </form>
  );
}
