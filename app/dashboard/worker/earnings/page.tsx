import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getWorkerBookings, getWorkerPayouts, getCommissionPercent } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { summarizeEarnings } from "@/lib/booking";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const metadata = { title: "Earnings" };

export default async function WorkerEarningsPage() {
  const user = await requireRole("worker");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  const [bookings, payouts, commission] = await Promise.all([
    getWorkerBookings(user.id),
    getWorkerPayouts(user.id),
    getCommissionPercent(),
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

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10">
      <PageHeader
        title={t("worker.earningsTitle")}
        description={`${t("worker.commissionNote")} ${commission}%`}
        action={
          <Link href="/dashboard/worker" className="btn btn-outline">
            {t("common.backToDashboard")}
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card">
          <p className="text-xs uppercase tracking-wide text-ink-500">{t("worker.earningsReleased")}</p>
          <p className="mt-2 text-2xl font-semibold">{formatMoney(earnings.released)}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase tracking-wide text-ink-500">{t("worker.earningsPending")}</p>
          <p className="mt-2 text-2xl font-semibold">{formatMoney(earnings.pending)}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase tracking-wide text-ink-500">{t("worker.grossEarned")}</p>
          <p className="mt-2 text-2xl font-semibold">{formatMoney(earnings.gross)}</p>
        </div>
      </div>

      <Card className="mt-8">
        <h2 className="text-lg font-semibold">{t("worker.payoutHistory")}</h2>
        {payouts.length === 0 ? (
          <EmptyState title={t("worker.noPayouts")} description={t("worker.noPayoutsHint")} />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("worker.reference")}</th>
                  <th>{t("booking.code")}</th>
                  <th>{t("worker.amount")}</th>
                  <th>{t("worker.commission")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("worker.releasedAt")}</th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((payout) => (
                  <tr key={payout.id}>
                    <td className="font-mono text-xs">{payout.reference ?? "—"}</td>
                    <td className="font-mono text-xs">{payout.booking?.code ?? "—"}</td>
                    <td className="font-medium">{formatMoney(Number(payout.amount))}</td>
                    <td>{formatMoney(Number(payout.commission_amount))}</td>
                    <td>
                      <StatusBadge status={payout.status} label={t(`payoutStatus.${payout.status}`)} />
                    </td>
                    <td>{payout.released_at ? payout.released_at.slice(0, 10) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-6">
        <h2 className="text-lg font-semibold">{t("worker.jobLedger")}</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>{t("booking.code")}</th>
                <th>{t("booking.date")}</th>
                <th>{t("booking.total")}</th>
                <th>{t("worker.commission")}</th>
                <th>{t("worker.youEarn")}</th>
                <th>{t("common.status")}</th>
              </tr>
            </thead>
            <tbody>
              {bookings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-ink-500">
                    {t("worker.noJobs")}
                  </td>
                </tr>
              ) : (
                bookings.map((booking) => (
                  <tr key={booking.id}>
                    <td className="font-mono text-xs">{booking.code}</td>
                    <td>{booking.scheduled_date}</td>
                    <td>{formatMoney(Number(booking.total_amount))}</td>
                    <td>{formatMoney(Number(booking.commission_amount))}</td>
                    <td className="font-medium">{formatMoney(Number(booking.worker_payout))}</td>
                    <td>
                      <StatusBadge status={booking.status} label={t(`status.${booking.status}`)} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
