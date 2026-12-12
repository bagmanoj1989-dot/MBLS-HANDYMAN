import "server-only";

import { cookies } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, translate, type Locale } from "./dictionary";

export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  const value = store.get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export type Translator = (key: string, vars?: Record<string, string | number>) => string;

export async function getTranslator(): Promise<{ locale: Locale; t: Translator }> {
  const locale = await getLocale();
  return { locale, t: (key, vars) => translate(locale, key, vars) };
}

export function getTranslator(locale: Locale): Translator {
  return (key, vars) => translate(locale, key, vars);
}

/** Pick the localised column with a graceful fallback. */
export function localized(
  locale: Locale,
  en: string | null | undefined,
  bn: string | null | undefined,
): string {
  if (locale === "bn") return (bn && bn.trim()) || en || "";
  return (en && en.trim()) || bn || "";
}
