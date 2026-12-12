import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getBankAccount, getWorkerBookings, getWorkerPayouts, getWorkerProfile } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate, localized } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { summarizeEarnings, payoutEligible, workerActions } from "@/lib/booking";
import { Alert, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const metadata = { title: "Worker dashboard" };

export default async function WorkerDashboardPage() {
  const user = await requireRole("worker");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  const [profile, bookings, payouts, bank] = await Promise.all([
    getWorkerProfile(user.id),
    getWorkerBookings(user.id),
    getWorkerPayouts(user.id),
    getBankAccount(user.id),
  ]);

  const releasedIds = new Set(payouts.filter((p) => p.status === "released").map((p) => p.booking_id));
  const earnings = summarizeEarnings(
    bookings.map((booking) => ({
      status: booking.status,
      payment_status: booking.payment_status,
      worker_payout: Number(booking.worker_payout),
      commission_amount: Number(booking.commission_amount),
      total_amount: Number(booking.total_amount),
    })),
    releasedIds,
    (booking, index) => bookings[index]?.id ?? String(index),
  );

  const newJobs = bookings.filter((booking) => booking.status === "pending");
  const activeJobs = bookings.filter((booking) => booking.status === "accepted" || booking.status === "in_progress");
  const status = profile?.status ?? "pending";

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10">
      <PageHeader
        title={`${t("worker.welcome")}, ${user.fullName || t("common.worker")}`}
        description={t("worker.dashboardHint")}
        action={
          <Link href="/dashboard/worker/jobs" className="btn btn-primary">
            {t("worker.viewJobs")}
          </Link>
        }
      />

      {status !== "approved" ? (
        <Alert tone={status === "rejected" ? "danger" : "warning"}>
          {status === "rejected" ? t("worker.rejectedNote") : t("worker.pendingNote")}
          {profile?.rejection_reason ? ` — ${profile.rejection_reason}` : ""}
        </Alert>
      ) : null}

      {!bank ? (
        <Alert tone="info">
          {t("worker.bankMissing")}{" "}
          <Link href="/dashboard/worker/profile" className="underline">
            {t("worker.addBank")}
          </Link>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: t("worker.newJobs"), value: String(newJobs.length) },
          { label: t("worker.activeJobs"), value: String(activeJobs.length) },
          { label: t("worker.earningsPending"), value: formatMoney(earnings.pending) },
          { label: t("worker.earningsReleased"), value: formatMoney(earnings.released) },
        ].map((stat) => (
          <div key={stat.label} className="card">
            <p className="text-xs uppercase tracking-wide text-ink-500">{stat.label}</p>
            <p className="mt-2 text-2xl font-semibold">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{t("worker.jobRequests")}</h2>
            <Link href="/dashboard/worker/jobs" className="text-sm font-medium text-brand-700">
              {t("customer.viewAll")}
            </Link>
          </div>
          {newJobs.length === 0 ? (
            <EmptyState title={t("worker.noNewJobs")} description={t("worker.noNewJobsHint")} />
          ) : (
            <ul className="mt-4 divide-y divide-ink-100">
              {newJobs.slice(0, 5).map((booking) => (
                <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">
                      {localized(locale, booking.category, t("common.service"))} ·{" "}
                      {formatMoney(booking.worker_payout)}
                    </p>
                    <p className="text-sm text-ink-500">
                      {booking.scheduled_date} · {booking.scheduled_slot} ·{" "}
                      {booking.customer?.full_name ?? t("common.customer")}
                    </p>
                  </div>
                  <StatusBadge status={booking.status} label={t(`status.${booking.status}`)} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">{t("worker.accountStatus")}</h2>
          <div className="mt-3 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-ink-500">{t("worker.verification")}</span>
              <StatusBadge status={status} label={t(`workerStatus.${status}`)} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-500">{t("worker.rating")}</span>
              <span className="font-medium">
                {Number(profile?.rating_avg ?? 0).toFixed(1)} ({profile?.rating_count ?? 0})
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-500">{t("worker.jobsDone")}</span>
              <span className="font-medium">{profile?.jobs_completed ?? 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-500">{t("worker.bank")}</span>
              <span className="font-medium">
                {bank ? `•••• ${bank.account_number_last4}` : t("worker.notAdded")}
              </span>
            </div>
          </div>
          <div className="mt-5 space-y-2 text-sm">
            <Link href="/dashboard/worker/profile" className="flex justify-between py-1">
              <span>{t("worker.profile")}</span>
              <span aria-hidden>→</span>
            </Link>
            <Link href="/dashboard/worker/services" className="flex justify-between py-1">
              <span>{t("worker.services")}</span>
              <span aria-hidden>→</span>
            </Link>
            <Link href="/dashboard/worker/earnings" className="flex justify-between py-1">
              <span>{t("worker.earnings")}</span>
              <span aria-hidden>→</span>
            </Link>
          </div>
        </Card>
      </div>

      {bookings.some((booking) =>
        payoutEligible({ bookingStatus: booking.status, paymentStatus: booking.payment_status }),
      ) ? (
        <Alert tone="info">
          {t("worker.payoutAutoNote")} {workerActions("accepted").length > 0 ? "" : ""}
        </Alert>
      ) : null}
    </div>
  );
}
