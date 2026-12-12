"use client";

import { useTransition } from "react";
import { setLocaleAction } from "@/app/actions/locale";
import { LOCALE_LABELS, type Locale } from "@/lib/i18n/dictionary";

export function LanguageSwitcher({ locale }: { locale: Locale }) {
  const [pending, startTransition] = useTransition();

  function change(next: Locale) {
    if (next === locale) return;
    const data = new FormData();
    data.set("locale", next);
    startTransition(async () => {
      await setLocaleAction(data);
    });
  }

  return (
    <div
      className="flex items-center rounded-lg border border-ink-200 bg-ink-50 p-0.5 text-xs font-semibold"
      role="group"
      aria-label="Language"
    >
      {(Object.keys(LOCALE_LABELS) as Locale[]).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => change(code)}
          disabled={pending}
          aria-pressed={locale === code}
          className={`rounded-md px-2 py-1 transition ${
            locale === code ? "bg-white text-brand-800 shadow-sm" : "text-ink-500 hover:text-ink-800"
          }`}
        >
          {code === "bn" ? "বাংলা" : "EN"}
        </button>
      ))}
    </div>
  );
}
