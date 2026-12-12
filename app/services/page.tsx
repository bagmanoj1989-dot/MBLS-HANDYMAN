import Link from "next/link";
import { getCategoriesWithWorkerCounts } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate, localized, localizedDescription } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { CategoryCard, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Service categories" };

export default async function ServicesPage() {
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);
  const categories = await getCategoriesWithWorkerCounts();

  return (
    <div className="space-y-6 py-4">
      <PageHeader title={t("landing.categoriesTitle")} subtitle={t("landing.categoriesSubtitle")} />

      {categories.length === 0 ? (
        <EmptyState
          title={t("common.noResults")}
          description={t("setup.desc")}
          action={
            <Link href="/setup" className="btn btn-primary">
              {t("setup.title")}
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <div key={category.id} className="card">
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-xl">
                  {category.icon ?? "🛠️"}
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold text-ink-900">{localized(locale, category)}</h2>
                  <p className="text-xs text-ink-500">
                    {category.worker_count} {t("common.workers")} · {t("common.from")}{" "}
                    {formatMoney(category.base_price, locale)}
                  </p>
                </div>
              </div>
              <p className="mt-3 line-clamp-2 text-sm text-ink-600">{localizedDescription(locale, category)}</p>
              <Link href={`/workers?category=${category.slug}`} className="btn btn-secondary btn-sm mt-4">
                {t("landing.browseAll")}
              </Link>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-ink-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-ink-900">{t("worker.dashboardTitle")}</h2>
        <p className="mt-1 text-sm text-ink-500">{t("brand.tagline")}</p>
        <Link href="/register?role=worker" className="btn btn-ghost btn-sm mt-3">
          {t("landing.ctaWorker")}
        </Link>
      </div>

      <CategoryCard href="/workers" icon="🔎" title={t("nav.workers")} meta={t("landing.workersSubtitle")} />
    </div>
  );
}
