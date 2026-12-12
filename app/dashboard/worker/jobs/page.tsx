import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getWorkerBookings, getWorkerPayouts } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate, localized } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { payoutEligible } from "@/lib/booking";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { JobDecisionButtons, JobStatusButtons } from "@/components/worker/job-actions";

export const metadata = { title: "Jobs" };

export default async function WorkerJobsPage() {
  const user = await requireRole("worker");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  const [bookings, payouts] = await Promise.all([getWorkerBookings(user.id), getWorkerPayouts(user.id)]);
  const payoutByBooking = new Map(payouts.map((payout) => [payout.booking_id, payout]));

  const groups = [
    { key: "pending", items: bookings.filter((b) => b.status === "pending") },
    { key: "active", items: bookings.filter((b) => b.status === "accepted" || b.status === "in_progress") },
    { key: "closed", items: bookings.filter((b) => ["completed", "cancelled", "rejected"].includes(b.status)) },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10">
      <PageHeader
        title={t("worker.jobsTitle")}
        description={t("worker.jobsHint")}
        action={
          <Link href="/dashboard/worker" className="btn btn-outline">
            {t("common.backToDashboard")}
          </Link>
        }
      />

      {bookings.length === 0 ? (
        <Card>
          <EmptyState title={t("worker.noJobs")} description={t("worker.noJobsHint")} />
        </Card>
      ) : null}

      {groups.map((group) =>
        group.items.length === 0 ? null : (
          <section key={group.key} className="mt-8">
            <h2 className="mb-3 text-lg font-semibold">
              {t(`worker.group.${group.key}`)} ({group.items.length})
            </h2>
            <div className="space-y-4">
              {group.items.map((booking) => {
                const payout = payoutByBooking.get(booking.id);
                const eligible = payoutEligible({
                  bookingStatus: booking.status,
                  paymentStatus: booking.payment_status,
                  payoutStatus: payout?.status ?? null,
                });
                return (
                  <Card key={booking.id}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">
                          {localized(locale, booking.category, t("common.service"))} ·{" "}
                          {localized(locale, booking.service, t("common.service"))}
                        </p>
                        <p className="text-sm text-ink-500">
                          {booking.code} · {booking.scheduled_date} · {booking.scheduled_slot}
                        </p>
                        <p className="mt-1 text-sm">
                          {t("common.customer")}: {booking.customer?.full_name ?? "—"} ·{" "}
                          {booking.customer?.phone ?? ""}
                        </p>
                        <p className="mt-1 text-sm text-ink-600">{booking.address}</p>
                        {booking.notes ? (
                          <p className="mt-1 text-sm text-ink-500">
                            {t("booking.notes")}: {booking.notes}
                          </p>
                        ) : null}
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-semibold">{formatMoney(booking.worker_payout)}</p>
                        <p className="text-xs text-ink-500">
                          {t("worker.youEarn")} · {t("booking.total")} {formatMoney(booking.total_amount)}
                        </p>
                        <div className="mt-2 flex flex-wrap justify-end gap-2">
                          <StatusBadge status={booking.status} label={t(`status.${booking.status}`)} />
                          <StatusBadge status={booking.payment_status} label={t(`payStatus.${booking.payment_status}`)} />
                          {payout ? (
                            <StatusBadge status={payout.status} label={t(`payoutStatus.${payout.status}`)} />
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {booking.status === "pending" ? (
                        <JobDecisionButtons
                          bookingId={booking.id}
                          labels={{ accept: t("worker.accept"), reject: t("worker.reject") }}
                        />
                      ) : null}
                      {booking.status === "accepted" ? (
                        <JobStatusButtons
                          bookingId={booking.id}
                          next="in_progress"
                          label={t("worker.startJob")}
                        />
                      ) : null}
                      {booking.status === "in_progress" ? (
                        <JobStatusButtons
                          bookingId={booking.id}
                          next="completed"
                          label={t("worker.completeJob")}
                        />
                      ) : null}
                      {booking.status === "completed" && booking.payment_status !== "paid" ? (
                        <p className="text-sm text-amber-700">{t("worker.awaitingPayment")}</p>
                      ) : null}
                      {eligible ? <p className="text-sm text-brand-700">{t("worker.payoutQueued")}</p> : null}
                      {payout?.status === "released" ? (
                        <p className="text-sm text-brand-700">
                          {t("worker.payoutReleasedOn")} {payout.released_at ? payout.released_at.slice(0, 10) : ""}
                        </p>
                      ) : null}
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>
        ),
      )}
    </div>
  );
}
