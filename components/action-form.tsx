"use client";

import { useActionState } from "react";
import type { ReactNode } from "react";
import type { ActionResult } from "@/lib/validation";

type Action = (prevState: ActionResult | null, formData: FormData) => Promise<ActionResult>;

/**
 * Progressive-enhancement form wrapper: works without JS (plain POST to the
 * server action) and shows inline validation errors when JS is available.
 */
export function ActionForm({
  action,
  children,
  className = "",
  hideMessage = false,
  confirm,
  resetOnSuccess = false,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  hideMessage?: boolean;
  confirm?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(action, null);

  return (
    <form
      action={formAction}
      className={className}
      aria-busy={pending}
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) {
          event.preventDefault();
        }
      }}
      key={resetOnSuccess && state?.ok ? "reset" : undefined}
    >
      {children}
      {!hideMessage && state && !state.ok ? (
        <p className="alert alert-danger mt-3" role="alert">
          {state.error}
        </p>
      ) : null}
      {!hideMessage && state && state.ok && state.message ? (
        <p className="alert alert-success mt-3" role="status">
          {state.message}
        </p>
      ) : null}
      {pending ? <p className="mt-2 text-xs text-ink-400">Working…</p> : null}
    </form>
  );
}

export function SubmitButton({
  children,
  className = "btn btn-primary",
  pendingLabel,
}: {
  children: ReactNode;
  className?: string;
  pendingLabel?: string;
}) {
  return (
    <button type="submit" className={className}>
      {children}
      {pendingLabel ? <span className="sr-only">{pendingLabel}</span> : null}
    </button>
  );
}
