import Link from "next/link";
import { redirect } from "next/navigation";
import { OtpForm } from "@/components/auth/otp-form";
import { EmailForm } from "@/components/auth/email-form";
import { getCurrentUser, dashboardPathFor } from "@/lib/auth";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";

export const metadata = { title: "Create account" };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; next?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect(dashboardPathFor(user.role));

  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);
  const params = await searchParams;
  const next = typeof params.next === "string" && params.next.startsWith("/") ? params.next : undefined;

  return (
    <div className="mx-auto max-w-lg py-6">
      <div className="rounded-2xl border border-ink-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold">{t("auth.registerTitle")}</h1>
        <p className="mt-1 text-sm text-ink-500">{t("auth.registerSubtitle")}</p>

        <div className="mt-5">
          <OtpForm locale={locale} mode="register" next={next} />
        </div>

        <details className="mt-5 rounded-xl border border-ink-200 bg-ink-50/70 p-4">
          <summary className="cursor-pointer text-sm font-semibold text-ink-700">{t("auth.emailTab")}</summary>
          <div className="mt-3">
            <EmailForm locale={locale} mode="register" next={next} />
          </div>
        </details>

        <div className="mt-5 rounded-xl bg-amber-50 p-4 text-xs text-amber-900">
          <p className="font-semibold">{t("auth.workerPendingNote")}</p>
          <p className="mt-1">{t("auth.adminLoginSubtitle")}</p>
        </div>

        <p className="mt-5 text-sm text-ink-500">
          {t("auth.haveAccount")}{" "}
          <Link href="/login" className="link">
            {t("auth.signIn")}
          </Link>
        </p>
      </div>
    </div>
  );
}
