import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getCategories, getWorkerServices } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate, localized } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { Alert, Card, EmptyState, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { saveWorkerServiceAction, toggleWorkerServiceAction } from "@/app/actions/worker";

export const metadata = { title: "My services" };

export default async function WorkerServicesPage() {
  const user = await requireRole("worker");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  const [services, categories] = await Promise.all([getWorkerServices(user.id), getCategories()]);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10">
      <PageHeader
        title={t("worker.servicesTitle")}
        description={t("worker.servicesHint")}
        action={
          <Link href="/dashboard/worker" className="btn btn-outline">
            {t("common.backToDashboard")}
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Card>
          <h2 className="text-lg font-semibold">{t("worker.addService")}</h2>
          <ActionForm action={saveWorkerServiceAction} className="mt-4 space-y-3">
            <div>
              <label className="label" htmlFor="categoryId">
                {t("worker.category")}
              </label>
              <select id="categoryId" name="categoryId" className="input" required>
                <option value="">{t("worker.chooseCategory")}</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {localized(locale, category, t("common.service"))}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="title">
                {t("worker.serviceTitle")}
              </label>
              <input id="title" name="title" className="input" required maxLength={120} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="price">
                  {t("worker.price")} (৳)
                </label>
                <input id="price" name="price" type="number" min={1} step="0.01" className="input" required />
              </div>
              <div>
                <label className="label" htmlFor="durationMinutes">
                  {t("worker.duration")}
                </label>
                <input
                  id="durationMinutes"
                  name="durationMinutes"
                  type="number"
                  min={15}
                  step={15}
                  defaultValue={60}
                  className="input"
                  required
                />
              </div>
            </div>
            <SubmitButton className="btn btn-primary w-full">{t("worker.saveService")}</SubmitButton>
          </ActionForm>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">
            {t("worker.myServices")} ({services.length})
          </h2>
          {services.length === 0 ? (
            <EmptyState title={t("worker.noServices")} description={t("worker.noServicesHint")} />
          ) : (
            <ul className="mt-4 divide-y divide-ink-100">
              {services.map((service) => (
                <li key={service.id} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{localized(locale, service, service.title_en)}</p>
                      <p className="text-sm text-ink-500">
                        {localized(locale, service.category, "—")} · {service.duration_minutes} {t("common.minutes")}
                      </p>
                    </div>
                    <p className="font-semibold">{formatMoney(Number(service.price))}</p>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <span className={`badge ${service.is_active ? "badge-success" : "badge-muted"}`}>
                      {service.is_active ? t("common.active") : t("common.inactive")}
                    </span>
                    <ActionForm action={toggleWorkerServiceAction}>
                      <input type="hidden" name="serviceId" value={service.id} />
                      <input type="hidden" name="isActive" value={String(service.is_active)} />
                      <SubmitButton className="btn btn-outline btn-sm">
                        {service.is_active ? t("worker.deactivate") : t("worker.activate")}
                      </SubmitButton>
                    </ActionForm>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Alert tone="info">
        {t("worker.servicesNote")}
      </Alert>
    </div>
  );
}
