import Link from "next/link";
import { getCategories, searchWorkers } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate, localized } from "@/lib/i18n/dictionary";
import { EmptyState, PageHeader, WorkerCard } from "@/components/ui";

export const metadata = { title: "Find workers" };

export default async function WorkersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; sort?: string }>;
}) {
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);
  const params = await searchParams;

  const q = typeof params.q === "string" ? params.q.slice(0, 80) : "";
  const categorySlug = typeof params.category === "string" ? params.category : "";
  const sort = params.sort === "price" ? "price" : "rating";

  const [categories, workers] = await Promise.all([
    getCategories(true),
    searchWorkers({ q, categorySlug: categorySlug || undefined, sort, limit: 40 }),
  ]);

  return (
    <div className="space-y-6 py-4">
      <PageHeader title={t("nav.workers")} subtitle={t("landing.workersSubtitle")} />

      <form className="card grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
        <input
          name="q"
          defaultValue={q}
          className="input"
          placeholder={t("common.searchPlaceholder")}
          aria-label={t("common.search")}
        />
        <select name="category" defaultValue={categorySlug} className="select" aria-label={t("common.category")}>
          <option value="">{t("common.allCategories")}</option>
          {categories.map((category) => (
            <option key={category.id} value={category.slug}>
              {localized(locale, category)}
            </option>
          ))}
        </select>
        <select name="sort" defaultValue={sort} className="select" aria-label={t("common.filter")}>
          <option value="rating">{t("common.sortRating")}</option>
          <option value="price">{t("common.sortPrice")}</option>
        </select>
        <button type="submit" className="btn btn-primary">
          {t("common.search")}
        </button>
      </form>

      {workers.length === 0 ? (
        <EmptyState title={t("common.noResults")} description={t("landing.workersSubtitle")} />
      ) : (
        <>
          <p className="text-sm text-ink-500">
            {workers.length} {t("common.workers")}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {workers.map((worker) => (
              <WorkerCard key={worker.id} worker={worker} locale={locale} />
            ))}
          </div>
        </>
      )}

      <p className="text-center text-sm text-ink-500">
        {t("auth.workerPendingNote")}{" "}
        <Link href="/register?role=worker" className="link">
          {t("landing.ctaWorker")}
        </Link>
      </p>
    </div>
  );
}
