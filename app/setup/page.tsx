import Link from "next/link";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import { envPresence } from "@/lib/supabase/config";

export const metadata = { title: "Setup" };

export default async function SetupPage() {
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);
  const env = envPresence();

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-6">
      <div>
        <h1 className="text-2xl font-bold">{t("setup.title")}</h1>
        <p className="mt-2 text-sm text-ink-500">{t("setup.desc")}</p>
      </div>

      <div className="card">
        <h2 className="text-sm font-bold uppercase tracking-wide text-ink-500">{t("setup.envTitle")}</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {Object.entries(env).map(([name, present]) => (
            <li key={name} className="flex items-center justify-between gap-3 border-b border-ink-100 pb-2 last:border-0">
              <code className="font-mono text-xs text-ink-700">{name}</code>
              <span className={present ? "badge badge-brand" : "badge badge-danger"}>
                {present ? t("common.configured") : t("common.notConfigured")}
              </span>
            </li>
          ))}
        </ul>
        <p className="hint mt-3">
          Add these in Settings → Environment variables (or <code>.env.local</code> for local development). Server-side
          secrets are never sent to the browser.
        </p>
      </div>

      <div className="card space-y-4 text-sm text-ink-600">
        <h2 className="text-sm font-bold uppercase tracking-wide text-ink-500">{t("setup.sqlTitle")}</h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li>{t("setup.step1")}</li>
          <li>{t("setup.step2")}</li>
          <li>{t("setup.step3")}</li>
          <li>{t("setup.step4")}</li>
        </ol>
        <p className="text-xs text-ink-500">{t("setup.docs")}</p>
      </div>

      <div className="card">
        <h2 className="text-sm font-bold uppercase tracking-wide text-ink-500">{t("setup.paymentTitle")}</h2>
        <p className="mt-2 text-sm text-ink-600">{t("setup.paymentDesc")}</p>
      </div>

      <div className="flex gap-3">
        <Link href="/" className="btn btn-primary">
          {t("nav.home")}
        </Link>
        <Link href="/login" className="btn btn-ghost">
          {t("auth.signIn")}
        </Link>
      </div>
    </div>
  );
}
