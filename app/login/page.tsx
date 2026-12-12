import Link from "next/link";
import { redirect } from "next/navigation";
import { OtpForm } from "@/components/auth/otp-form";
import { EmailForm } from "@/components/auth/email-form";
import { getCurrentUser, dashboardPathFor } from "@/lib/auth";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";

export const metadata = { title: "Login" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect(dashboardPathFor(user.role));

  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);
  const params = await searchParams;
  const next = typeof params.next === "string" && params.next.startsWith("/") ? params.next : undefined;

  return (
    <div className="mx-auto grid max-w-4xl gap-6 py-6 md:grid-cols-2">
      <div className="hidden md:block">
        <div className="rounded-3xl bg-gradient-to-br from-brand-800 via-brand-700 to-brand-900 p-8 text-white">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-200">{t("brand.name")}</p>
          <h1 className="mt-3 text-2xl font-bold leading-snug">{t("brand.heroTitle")}</h1>
          <p className="mt-3 text-sm text-brand-100">{t("brand.heroSubtitle")}</p>
          <ul className="mt-6 space-y-3 text-sm text-brand-50">
            <li>✓ {t("landing.trust1Title")}</li>
            <li>✓ {t("landing.trust2Title")}</li>
            <li>✓ {t("landing.trust3Title")}</li>
          </ul>
        </div>
      </div>

      <div className="rounded-2xl border border-ink-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold">{t("auth.loginTitle")}</h2>
        <p className="mt-1 text-sm text-ink-500">{t("auth.loginSubtitle")}</p>

        <div className="mt-5">
          <OtpForm locale={locale} mode="login" next={next} />
        </div>

        <details className="mt-5 rounded-xl border border-ink-200 bg-ink-50/70 p-4">
          <summary className="cursor-pointer text-sm font-semibold text-ink-700">{t("auth.emailTab")}</summary>
          <div className="mt-3">
            <EmailForm locale={locale} mode="login" next={next} />
          </div>
        </details>

        <p className="mt-5 text-sm text-ink-500">
          {t("auth.noAccount")}{" "}
          <Link href="/register" className="link">
            {t("nav.register")}
          </Link>
        </p>
      </div>
    </div>
  );
}
