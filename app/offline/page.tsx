import Link from "next/link";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";

export const metadata = { title: "Offline" };

export default async function OfflinePage() {
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-4xl" aria-hidden="true">
        📶
      </p>
      <h1 className="mt-4 text-xl font-bold">{t("brand.name")}</h1>
      <p className="mt-2 text-sm text-ink-500">{t("common.error")}</p>
      <Link href="/" className="btn btn-primary mt-6">
        {t("nav.home")}
      </Link>
    </div>
  );
}
