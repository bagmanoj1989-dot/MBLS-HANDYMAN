import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getCustomerBookings, getPaymentsForBooking, getRefundsForBooking } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate, localized } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const metadata = { title: "Payment history" };

export default async function CustomerPaymentsPage() {
  const user = await requireRole("customer");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  const bookings = await getCustomerBookings(user.id);
  const rows = await Promise.all(
    bookings.map(async (booking) => ({
      booking,
      payments: await getPaymentsForBooking(booking.id),
      refunds: await getRefundsForBooking(booking.id),
    })),
  );

  const payments = rows.flatMap((row) => row.payments.map((payment) => ({ ...payment, booking: row.booking })));
  const refunds = rows.flatMap((row) => row.refunds.map((refund) => ({ ...refund, booking: row.booking })));
  const paidTotal = payments
    .filter((p) => p.status === "paid")
    .reduce((sum, p) => sum + Number(p.amount), 0);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10">
      <PageHeader title={t("customer.paymentHistory")} description={t("customer.paymentHistoryHint")} />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card">
          <p className="text-xs uppercase tracking-wide text-ink-500">{t("customer.totalPaid")}</p>
          <p className="mt-2 text-2xl font-semibold">{formatMoney(paidTotal)}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase tracking-wide text-ink-500">{t("customer.transactions")}</p>
          <p className="mt-2 text-2xl font-semibold">{payments.length}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase tracking-wide text-ink-500">{t("admin.refunds")}</p>
          <p className="mt-2 text-2xl font-semibold">{refunds.length}</p>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">{t("customer.paymentRecords")}</h2>
          {payments.length === 0 ? (
            <EmptyState title={t("customer.noPayments")} description={t("customer.noPaymentsHint")} />
          ) : (
            <ul className="mt-3 divide-y divide-ink-100 text-sm">
              {payments.map((payment) => (
                <li key={payment.id} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <Link
                      href={`/dashboard/customer/bookings/${payment.booking.id}`}
                      className="font-medium text-brand-700"
                    >
                      {payment.booking.code}
                    </Link>
                    <StatusBadge status={payment.status} label={t(`payStatus.${payment.status}`)} />
                  </div>
                  <p className="mt-1 text-xs text-ink-500">
                    {formatMoney(payment.amount)} · {payment.provider} ·{" "}
                    {localized(locale, payment.booking.category, t("common.service"))}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">{t("admin.refunds")}</h2>
          {refunds.length === 0 ? (
            <EmptyState title={t("customer.noRefunds")} description={t("customer.noRefundsHint")} />
          ) : (
            <ul className="mt-3 divide-y divide-ink-100 text-sm">
              {refunds.map((refund) => (
                <li key={refund.id} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium">{formatMoney(refund.amount)}</span>
                    <StatusBadge status={refund.status} label={t(`refundStatus.${refund.status}`)} />
                  </div>
                  <p className="mt-1 text-xs text-ink-500">{refund.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
