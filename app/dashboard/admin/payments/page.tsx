import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getAdminPayments, getAdminPayouts, getAdminBookings } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { payoutEligible } from "@/lib/booking";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { PayoutButtons } from "@/components/admin/action-buttons";

export const metadata = { title: "Payments" };

export default async function AdminPaymentsPage() {
  await requireRole("admin");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  const [payments, payouts, bookings] = await Promise.all([
    getAdminPayments(),
    getAdminPayouts(),
    getAdminBookings("completed"),
  ]);

  const payoutByBooking = new Map<string, any>(payouts.map((payout: any) => [payout.booking_id, payout]));
  const eligible = (bookings as any[]).filter((booking) => {
    const payout = payoutByBooking.get(booking.id);
    return (
      payoutEligible({
        bookingStatus: booking.status,
        paymentStatus: booking.payment_status,
        payoutStatus: payout?.status ?? null,
      }) || payout?.status === "released"
    );
  });

  const labels = {
    approve: t("admin.approve"),
    reject: t("admin.reject"),
    suspend: t("admin.suspend"),
    reinstate: t("admin.reinstate"),
    reason: t("admin.reason"),
    verify: t("admin.verifyBank"),
    unverify: t("admin.unverifyBank"),
    block: t("admin.block"),
    unblock: t("admin.unblock"),
    release: t("admin.releasePayout"),
    markPaid: t("admin.markPaid"),
    approveRefund: t("admin.approveRefund"),
    rejectRefund: t("admin.rejectRefund"),
    processRefund: t("admin.processRefund"),
    cancelBooking: t("admin.cancelBooking"),
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-10">
      <PageHeader
        title={t("admin.paymentsTitle")}
        description={t("admin.paymentsHint")}
        action={
          <Link href="/dashboard/admin" className="btn btn-outline">
            {t("common.backToDashboard")}
          </Link>
        }
      />

      <Card>
        <h2 className="text-lg font-semibold">{t("admin.transactions")}</h2>
        {payments.length === 0 ? (
          <EmptyState title={t("admin.noPayments")} description={t("admin.noPaymentsHint")} />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("admin.transactionId")}</th>
                  <th>{t("admin.bookingCode")}</th>
                  <th>{t("admin.provider")}</th>
                  <th className="text-right">{t("common.amount")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("admin.verifiedAt")}</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment: any) => (
                  <tr key={payment.id}>
                    <td className="font-mono text-xs">{payment.transaction_id ?? "—"}</td>
                    <td className="font-mono text-xs">{payment.booking?.code ?? "—"}</td>
                    <td>{payment.provider}</td>
                    <td className="text-right">{formatMoney(payment.amount)}</td>
                    <td>
                      <StatusBadge status={payment.status} label={t(`status.${payment.status}`)} />
                    </td>
                    <td className="whitespace-nowrap text-xs text-ink-500">
                      {payment.verified_at ? new Date(payment.verified_at).toLocaleString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">{t("admin.payoutRelease")}</h2>
        <p className="mt-1 text-sm text-ink-500">{t("admin.payoutReleaseHint")}</p>
        {eligible.length === 0 ? (
          <EmptyState title={t("admin.noEligiblePayouts")} description={t("admin.noEligiblePayoutsHint")} />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("admin.bookingCode")}</th>
                  <th>{t("admin.worker")}</th>
                  <th className="text-right">{t("common.total")}</th>
                  <th className="text-right">{t("admin.commission")}</th>
                  <th className="text-right">{t("admin.workerPayout")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {eligible.map((booking: any) => {
                  const payout = payoutByBooking.get(booking.id);
                  return (
                    <tr key={booking.id}>
                      <td className="font-mono text-xs">{booking.code}</td>
                      <td>{booking.worker?.full_name ?? "—"}</td>
                      <td className="text-right">{formatMoney(booking.total_amount)}</td>
                      <td className="text-right">{formatMoney(booking.commission_amount)}</td>
                      <td className="text-right">{formatMoney(booking.worker_payout)}</td>
                      <td>
                        {payout ? (
                          <StatusBadge status={payout.status} label={t(`status.${payout.status}`)} />
                        ) : (
                          <span className="badge badge-muted">{t("admin.notReleased")}</span>
                        )}
                      </td>
                      <td>
                        <PayoutButtons
                          bookingId={booking.id}
                          payoutId={payout?.id}
                          payoutStatus={payout?.status}
                          labels={labels}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">{t("admin.payoutHistory")}</h2>
        {payouts.length === 0 ? (
          <EmptyState title={t("worker.noPayouts")} description={t("admin.payoutHistoryHint")} />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("common.date")}</th>
                  <th>{t("admin.bookingCode")}</th>
                  <th className="text-right">{t("common.amount")}</th>
                  <th className="text-right">{t("admin.commission")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("admin.reference")}</th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((payout: any) => (
                  <tr key={payout.id}>
                    <td className="whitespace-nowrap text-sm">
                      {new Date(payout.released_at ?? payout.created_at).toLocaleDateString()}
                    </td>
                    <td className="font-mono text-xs">{payout.booking?.code ?? "—"}</td>
                    <td className="text-right">{formatMoney(payout.amount)}</td>
                    <td className="text-right">{formatMoney(payout.commission_amount)}</td>
                    <td>
                      <StatusBadge status={payout.status} label={t(`status.${payout.status}`)} />
                    </td>
                    <td className="text-xs text-ink-500">{payout.reference ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
