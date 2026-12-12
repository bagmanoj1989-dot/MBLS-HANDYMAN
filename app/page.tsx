import Link from "next/link";
import { getCategoriesWithWorkerCounts, getPlatformStats, searchWorkers } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate, localized } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { CategoryCard, WorkerCard, SectionHeading, EmptyState } from "@/components/ui";

export default async function HomePage() {
  const locale = await getLocale();
  const t = (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars);

  const [categories, stats, featured] = await Promise.all([
    getCategoriesWithWorkerCounts(),
    getPlatformStats(),
    searchWorkers({ sort: "rating", limit: 6 }),
  ]);

  return (
    <div className="space-y-14 py-4">
      {/* hero */}
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-brand-800 via-brand-700 to-brand-900 text-white shadow-xl">
        <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-brand-100">
              {t("brand.name")} · {t("brand.long")}
            </span>
            <h1 className="mt-4 text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">{t("brand.heroTitle")}</h1>
            <p className="mt-4 max-w-xl text-sm text-brand-50 sm:text-base">{t("brand.heroSubtitle")}</p>

            <form action="/workers" className="mt-6 flex flex-col gap-2 sm:flex-row">
              <input
                name="q"
                className="input border-transparent bg-white/95 text-ink-900 placeholder:text-ink-400"
                placeholder={t("common.searchPlaceholder")}
                aria-label={t("common.search")}
              />
              <select
                name="category"
                className="select border-transparent bg-white/95 text-ink-900 sm:w-56"
                aria-label={t("common.category")}
                defaultValue=""
              >
                <option value="">{t("common.allCategories")}</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.slug}>
                    {localized(locale, category)}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn bg-white text-brand-800 hover:bg-brand-50">
                {t("common.search")}
              </button>
            </form>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/workers" className="btn bg-brand-500 text-white hover:bg-brand-400">
                {t("landing.ctaBook")}
              </Link>
              <Link href="/register?role=worker" className="btn border border-white/40 text-white hover:bg-white/10">
                {t("landing.ctaWorker")}
              </Link>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3">
            {[
              { label: t("landing.statsWorkers"), value: stats.workers },
              { label: t("landing.statsCategories"), value: stats.categories },
              { label: t("landing.statsJobs"), value: stats.jobs },
              { label: t("landing.statsRating"), value: stats.rating ? stats.rating.toFixed(1) : "—" },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl bg-white/10 p-4 backdrop-blur">
                <dt className="text-xs font-medium uppercase tracking-wide text-brand-100">{item.label}</dt>
                <dd className="mt-1 text-2xl font-bold">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* categories */}
      <section>
        <SectionHeading
          title={t("landing.categoriesTitle")}
          subtitle={t("landing.categoriesSubtitle")}
          action={
            <Link href="/services" className="link text-sm">
              {t("landing.browseAll")} →
            </Link>
          }
        />
        {categories.length === 0 ? (
          <EmptyState title={t("common.noResults")} description={t("setup.desc")} />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {categories.slice(0, 8).map((category) => (
              <CategoryCard
                key={category.id}
                href={`/workers?category=${category.slug}`}
                icon={category.icon}
                title={localized(locale, category)}
                meta={`${category.worker_count} ${t("common.workers")}`}
                price={`${t("common.from")} ${formatMoney(category.base_price, locale)}`}
              />
            ))}
          </div>
        )}
      </section>

      {/* featured workers */}
      <section>
        <SectionHeading
          title={t("landing.workersTitle")}
          subtitle={t("landing.workersSubtitle")}
          action={
            <Link href="/workers" className="link text-sm">
              {t("landing.browseAll")} →
            </Link>
          }
        />
        {featured.length === 0 ? (
          <EmptyState title={t("common.noResults")} description={t("landing.workersSubtitle")} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((worker) => (
              <WorkerCard key={worker.id} worker={worker} locale={locale} />
            ))}
          </div>
        )}
      </section>

      {/* how it works */}
      <section>
        <SectionHeading title={t("landing.howTitle")} />
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["landing.how1Title", "landing.how1Desc"],
            ["landing.how2Title", "landing.how2Desc"],
            ["landing.how3Title", "landing.how3Desc"],
            ["landing.how4Title", "landing.how4Desc"],
          ].map(([titleKey, descKey], index) => (
            <li key={titleKey} className="card">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">
                {index + 1}
              </span>
              <h3 className="mt-3 text-sm font-semibold text-ink-900">{t(titleKey)}</h3>
              <p className="mt-1 text-sm text-ink-500">{t(descKey)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* trust */}
      <section className="rounded-3xl border border-ink-200 bg-white p-6 sm:p-8">
        <SectionHeading title={t("landing.trustTitle")} />
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            ["landing.trust1Title", "landing.trust1Desc"],
            ["landing.trust2Title", "landing.trust2Desc"],
            ["landing.trust3Title", "landing.trust3Desc"],
          ].map(([titleKey, descKey]) => (
            <div key={titleKey}>
              <h3 className="text-sm font-semibold text-ink-900">{t(titleKey)}</h3>
              <p className="mt-1 text-sm text-ink-500">{t(descKey)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* cta */}
      <section className="rounded-3xl bg-ink-900 p-8 text-white sm:flex sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold sm:text-2xl">{t("landing.ctaTitle")}</h2>
          <p className="mt-2 text-sm text-ink-300">{t("landing.ctaSubtitle")}</p>
        </div>
        <div className="mt-5 flex flex-wrap gap-3 sm:mt-0">
          <Link href="/register" className="btn bg-brand-500 text-white hover:bg-brand-400">
            {t("landing.ctaBook")}
          </Link>
          <Link href="/register?role=worker" className="btn border border-white/30 text-white hover:bg-white/10">
            {t("landing.ctaWorker")}
          </Link>
        </div>
      </section>
    </div>
  );
}
