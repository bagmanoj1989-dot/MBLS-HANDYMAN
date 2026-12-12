import Link from "next/link";
import { notFound } from "next/navigation";
import { getWorkerDetail } from "@/lib/queries";
import { getCurrentUser } from "@/lib/auth";
import { getLocale } from "@/lib/i18n/server";
import { translate, localized, localizedDescription } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { Alert, Card, EmptyState, PageHeader, Stars, StatusBadge } from "@/components/ui";
import { BookingForm } from "@/components/customer/booking-form";

export default async function WorkerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [detail, locale, user] = await Promise.all([getWorkerDetail(id), getLocale(), getCurrentUser()]);
  if (!detail) notFound();

  const t = (key: string) => translate(locale, key);
  const { worker, services, reviews } = detail;
  const bio = locale === "bn" && worker.bio_bn ? worker.bio_bn : worker.bio_en;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10">
      <PageHeader
        title={worker.full_name ?? t("worker.unnamed")}
        description={`${[worker.area, worker.city].filter(Boolean).join(", ") || t("common.notProvided")} · ${
          worker.experience_years
        } ${t("worker.yearsExperience")}`}
        action={
          <Link href="/workers" className="btn btn-ghost">
            {t("customer.backToSearch")}
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Card>
            <div className="flex items-center gap-3">
              <Stars rating={Number(worker.rating_avg)} count={worker.rating_count} />
              <span className="text-sm text-ink-500">
                {worker.jobs_completed} {t("worker.jobsDone")}
              </span>
            </div>
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-ink-700">
              {bio || t("worker.noBio")}
            </p>
            {worker.skills?.length ? (
              <ul className="mt-4 flex flex-wrap gap-2">
                {worker.skills.map((skill) => (
                  <li key={skill} className="badge badge-neutral">
                    {skill}
                  </li>
                ))}
              </ul>
            ) : null}
            <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-ink-500">{t("worker.serviceRadius")}</dt>
                <dd className="font-medium">
                  {worker.service_radius_km} {t("common.km")}
                </dd>
              </div>
              <div>
                <dt className="text-ink-500">{t("worker.hourlyRate")}</dt>
                <dd className="font-medium">{formatMoney(worker.hourly_rate)}</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <h2 className="text-lg font-semibold">{t("worker.servicesOffered")}</h2>
            {services.length === 0 ? (
              <EmptyState title={t("worker.noServices")} description={t("worker.noServicesHint")} />
            ) : (
              <ul className="mt-4 divide-y divide-ink-100">
                {services.map((service) => (
                  <li key={service.id} className="flex items-start justify-between gap-4 py-3">
                    <div>
                      <p className="font-medium">
                        {localized(locale, service.category, t("common.service"))}
                      </p>
                      {service.description ? (
                        <p className="text-sm text-ink-500">
                          {localizedDescription(locale, service)}
                        </p>
                      ) : null}
                    </div>
                    <span className="whitespace-nowrap font-semibold text-brand-700">
                      {formatMoney(service.price)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="text-lg font-semibold">{t("customer.reviews")}</h2>
            {reviews.length === 0 ? (
              <EmptyState title={t("customer.noReviews")} description={t("customer.noReviewsHint")} />
            ) : (
              <ul className="mt-4 space-y-4">
                {reviews.map((review) => (
                  <li key={review.id} className="rounded-xl bg-ink-50 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium">
                        {review.customer?.full_name ?? t("common.customer")}
                      </p>
                      <Stars rating={review.rating} />
                    </div>
                    {review.comment ? (
                      <p className="mt-2 text-sm text-ink-700">{review.comment}</p>
                    ) : null}
                    <p className="mt-1 text-xs text-ink-400">
                      {new Date(review.created_at).toLocaleDateString()}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <h2 className="text-lg font-semibold">{t("customer.bookThisWorker")}</h2>
            {services.length === 0 ? (
              <Alert tone="warning">{t("worker.noServicesHint")}</Alert>
            ) : !user ? (
              <div className="mt-3 space-y-3">
                <Alert tone="info">{t("error.signInRequired")}</Alert>
                <Link
                  href={`/login?next=/workers/${worker.id}`}
                  className="btn btn-primary w-full justify-center"
                >
                  {t("auth.signIn")}
                </Link>
              </div>
            ) : user.role !== "customer" ? (
              <Alert tone="info">{t("customer.customerOnly")}</Alert>
            ) : (
              <BookingForm
                workerId={worker.id}
                services={services.map((service) => ({
                  id: service.id,
                  label: `${localized(locale, service.category, t("common.service"))} · ${formatMoney(
                    service.price,
                  )}`,
                }))}
                labels={{
                  service: t("customer.selectService"),
                  date: t("customer.selectDate"),
                  slot: t("customer.selectTime"),
                  address: t("customer.address"),
                  addressPlaceholder: t("customer.addressPlaceholder"),
                  notes: t("customer.notes"),
                  submit: t("customer.confirmBooking"),
                }}
                slots={[
                  { value: "09:00-11:00", label: t("slot.morning") },
                  { value: "11:00-13:00", label: t("slot.lateMorning") },
                  { value: "14:00-16:00", label: t("slot.afternoon") },
                  { value: "16:00-18:00", label: t("slot.evening") },
                  { value: "18:00-20:00", label: t("slot.night") },
                ]}
                today={new Date().toISOString().slice(0, 10)}
              />
            )}
          </Card>

          <Card>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">
              {t("worker.verification")}
            </h2>
            <div className="mt-3">
              <StatusBadge status={worker.status ?? "approved"} label={t("workerStatus.approved")} />
            </div>
            <p className="mt-3 text-xs text-ink-500">{t("worker.verifiedNote")}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
