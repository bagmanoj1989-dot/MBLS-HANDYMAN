import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getCategoriesForAdmin } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { saveCategoryAction } from "@/app/actions/admin";

export const metadata = { title: "Service categories" };

export default async function AdminCategoriesPage() {
  await requireRole("admin");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  const categories = await getCategoriesForAdmin();

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10">
      <PageHeader
        title={t("admin.categories")}
        description={t("admin.categoryHint")}
        action={
          <Link href="/dashboard/admin" className="btn btn-outline">
            {t("common.backToDashboard")}
          </Link>
        }
      />

      <Card className="mb-8">
        <h2 className="text-lg font-semibold">{t("admin.addCategory")}</h2>
        <ActionForm action={saveCategoryAction} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="name_en">
              {t("admin.nameEn")}
            </label>
            <input id="name_en" name="name_en" className="input" required maxLength={80} />
          </div>
          <div>
            <label className="label" htmlFor="name_bn">
              {t("admin.nameBn")}
            </label>
            <input id="name_bn" name="name_bn" className="input" maxLength={80} />
          </div>
          <div>
            <label className="label" htmlFor="slug">
              {t("admin.slug")}
            </label>
            <input id="slug" name="slug" className="input" placeholder="electrician" maxLength={60} />
          </div>
          <div>
            <label className="label" htmlFor="icon">
              {t("admin.icon")}
            </label>
            <input id="icon" name="icon" className="input" placeholder="⚡" maxLength={8} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="description_en">
              {t("admin.descriptionEn")}
            </label>
            <input id="description_en" name="description_en" className="input" maxLength={200} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="description_bn">
              {t("admin.descriptionBn")}
            </label>
            <input id="description_bn" name="description_bn" className="input" maxLength={200} />
          </div>
          <div className="flex items-end">
            <SubmitButton className="btn btn-primary">{t("admin.addCategory")}</SubmitButton>
          </div>
        </ActionForm>
      </Card>

      {categories.length === 0 ? (
        <Card>
          <EmptyState title={t("admin.noCategories")} description={t("admin.noCategoriesHint")} />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {categories.map((category) => (
            <Card key={category.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    <span aria-hidden className="mr-2">
                      {category.icon ?? "🛠"}
                    </span>
                    {category.name_en}
                  </p>
                  <p className="text-sm text-ink-500">{category.name_bn ?? "—"}</p>
                  <p className="mt-1 text-xs text-ink-400">/{category.slug}</p>
                </div>
                <span className={`badge ${category.is_active ? "badge-success" : "badge-muted"}`}>
                  {category.is_active ? t("admin.active") : t("admin.inactive")}
                </span>
              </div>

              <ActionForm action={saveCategoryAction} className="mt-4 grid gap-3">
                <input type="hidden" name="id" value={category.id} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    name="name_en"
                    defaultValue={category.name_en}
                    className="input"
                    aria-label={t("admin.nameEn")}
                    required
                  />
                  <input
                    name="name_bn"
                    defaultValue={category.name_bn ?? ""}
                    className="input"
                    aria-label={t("admin.nameBn")}
                  />
                </div>
                <input
                  name="icon"
                  defaultValue={category.icon ?? ""}
                  className="input"
                  aria-label={t("admin.icon")}
                  maxLength={8}
                />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="is_active" defaultChecked={category.is_active} />
                  {t("admin.activeCategory")}
                </label>
                <SubmitButton className="btn btn-outline btn-sm">{t("common.save")}</SubmitButton>
              </ActionForm>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
