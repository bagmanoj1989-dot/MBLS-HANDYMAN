import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getBookingById, getPaymentsForBooking, getRefundsForBooking } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate, localized, localizedDescription } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { canPay, canReview, canTransition } from "@/lib/booking";
import { paymentGatewayConfigured } from "@/lib/payments/gateway";
import { Alert, Card, KeyValue, PageHeader, Stars, StatusBadge } from "@/components/ui";
import { CancelBookingForm, PayNowForm, RefundRequestForm, ReviewForm } from "@/components/customer/booking-actions";

const PAYMENT_FLAGS: Record<string, { tone: "success" | "danger" | "warning" | "info"; key: string }> = {
  success: { tone: "success", key: "customer.paySuccess" },
  failed: { tone: "danger", key: "customer.payFailed" },
  pending: { tone: "warning", key: "customer.payPending" },
  error: { tone: "danger", key: "customer.payError" },
  mismatch: { tone: "danger", key: "customer.payMismatch" },
  unconfigured: { tone: "warning", key: "customer.payUnconfigured" },
  notpayable: { tone: "warning", key: "customer.payNotPayable" },
  notfound: { tone: "danger", key: "customer.payUnknown" },
  invalid: { tone: "danger", key: "customer.payUnknown" },
  unknown: { tone: "warning", key: "customer.payUnknown" },
};

export default async function CustomerBookingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ payment?: string }>;
}) {
  const user = await requireRole("customer");
  const { id } = await params;
  const { payment } = await searchParams;
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  const booking = await getBookingById(id);
  if (!booking || booking.customer_id !== user.id) notFound();

  const [payments, refunds] = await Promise.all([
    getPaymentsForBooking(booking.id),
    getRefundsForBooking(booking.id),
  ]);

  const flag = payment ? PAYMENT_FLAGS[payment] : undefined;
  const payable = canPay({ bookingStatus: booking.status, paymentStatus: booking.payment_status });
  const gatewayReady = paymentGatewayConfigured();
  const canCancel = canTransition(booking.status, "cancelled") && booking.payment_status !== "paid";
  const reviewable = canReview({
    bookingStatus: booking.status,
    paymentStatus: booking.payment_status,
    alreadyReviewed: Boolean(booking.review),
  });
  const refundable =
    booking.payment_status === "paid" && !refunds.some((r) => r.status !== "rejected");

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10">
      <PageHeader
        title={`${t("customer.booking")} ${booking.code}`}
        description={`${localized(locale, booking.category, t("common.service"))} · ${
          booking.worker?.full_name ?? t("common.worker")
        }`}
        action={
          <Link href="/dashboard/customer/bookings" className="btn btn-ghost">
            {t("common.back")}
          </Link>
        }
      />

      {flag ? <Alert tone={flag.tone}>{t(flag.key)}</Alert> : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Card>
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={booking.status} label={t(`status.${booking.status}`)} />
              <StatusBadge
                status={booking.payment_status}
                label={t(`payStatus.${booking.payment_status}`)}
              />
            </div>
            <dl className="mt-5 grid gap-4 sm:grid-cols-2">
              <KeyValue label={t("common.schedule")} value={`${booking.scheduled_date} · ${booking.scheduled_slot}`} />
              <KeyValue label={t("common.amount")} value={formatMoney(booking.total_amount)} />
              <KeyValue label={t("customer.address")} value={booking.address} />
              <KeyValue
                label={t("common.service")}
                value={
                  booking.service
                    ? localizedDescription(locale, booking.service) || booking.service.title_en
                    : localized(locale, booking.category, t("common.service"))
                }
              />
            </dl>
            {booking.notes ? (
              <div className="mt-4 rounded-xl bg-ink-50 p-3 text-sm text-ink-700">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                  {t("customer.notes")}
                </p>
                <p className="mt-1 whitespace-pre-line">{booking.notes}</p>
              </div>
            ) : null}
            {booking.cancellation_reason ? (
              <p className="mt-4 text-sm text-danger-600">
                {t("customer.cancellationReason")}: {booking.cancellation_reason}
              </p>
            ) : null}
          </Card>

          <Card>
            <h2 className="text-lg font-semibold">{t("customer.paymentRecords")}</h2>
            {payments.length === 0 ? (
              <p className="mt-3 text-sm text-ink-500">{t("customer.noPayments")}</p>
            ) : (
              <ul className="mt-3 divide-y divide-ink-100 text-sm">
                {payments.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="font-medium">
                        {formatMoney(row.amount)} · {row.provider}
                      </p>
                      <p className="text-xs text-ink-500">
                        {row.transaction_id ?? row.provider_ref ?? "—"} ·{" "}
                        {row.verified_at ? new Date(row.verified_at).toLocaleString() : t("customer.unverified")}
                      </p>
                    </div>
                    <StatusBadge status={row.status} label={t(`payStatus.${row.status}`)} />
                  </li>
                ))}
              </ul>
            )}

            {refunds.length > 0 ? (
              <>
                <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide text-ink-500">
                  {t("admin.refunds")}
                </h3>
                <ul className="mt-2 divide-y divide-ink-100 text-sm">
                  {refunds.map((refund) => (
                    <li key={refund.id} className="flex items-center justify-between gap-2 py-3">
                      <div>
                        <p className="font-medium">{formatMoney(refund.amount)}</p>
                        <p className="text-xs text-ink-500">{refund.reason}</p>
                      </div>
                      <StatusBadge status={refund.status} label={t(`refundStatus.${refund.status}`)} />
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </Card>

          {booking.review ? (
            <Card>
              <h2 className="text-lg font-semibold">{t("customer.yourReview")}</h2>
              <div className="mt-2 flex items-center gap-2">
                <Stars rating={booking.review.rating} />
                <span className="text-sm text-ink-500">
                  {new Date(booking.review.created_at).toLocaleDateString()}
                </span>
              </div>
              {booking.review.comment ? (
                <p className="mt-2 text-sm text-ink-700">{booking.review.comment}</p>
              ) : null}
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          {payable ? (
            <Card>
              <h2 className="text-lg font-semibold">{t("customer.payNow")}</h2>
              <p className="mt-1 text-sm text-ink-500">
                {formatMoney(booking.total_amount)} · {t("customer.securePayment")}
              </p>
              {gatewayReady ? (
                <div className="mt-4">
                  <PayNowForm bookingId={booking.id} label={t("customer.payNow")} />
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <Alert tone="warning">{t("customer.payUnconfigured")}</Alert>
                  <Link href="/setup" className="btn btn-outline w-full justify-center">
                    {t("setup.title")}
                  </Link>
                </div>
              )}
            </Card>
          ) : null}

          {reviewable ? (
            <Card>
              <h2 className="text-lg font-semibold">{t("customer.leaveReview")}</h2>
              <ReviewForm
                bookingId={booking.id}
                labels={{
                  rating: t("customer.rating"),
                  comment: t("customer.comment"),
                  submit: t("customer.submitReview"),
                }}
              />
            </Card>
          ) : null}

          {refundable ? (
            <Card>
              <h2 className="text-lg font-semibold">{t("customer.requestRefund")}</h2>
              <p className="mt-1 text-xs text-ink-500">{t("customer.refundPolicy")}</p>
              <RefundRequestForm
                bookingId={booking.id}
                max={Number(booking.total_amount)}
                labels={{
                  amount: t("common.amount"),
                  reason: t("customer.refundReason"),
                  submit: t("customer.requestRefund"),
                }}
              />
            </Card>
          ) : null}

          {canCancel ? (
            <Card>
              <h2 className="text-lg font-semibold">{t("common.cancel")}</h2>
              <CancelBookingForm
                bookingId={booking.id}
                labels={{
                  reason: t("customer.cancelReason"),
                  submit: t("customer.cancelBooking"),
                  confirm: t("customer.cancelConfirm"),
                }}
              />
            </Card>
          ) : null}

          {booking.worker_id ? (
            <Card>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">
                {t("common.worker")}
              </h2>
              <p className="mt-2 font-medium">{booking.worker?.full_name ?? t("common.worker")}</p>
              <Link
                href={`/workers/${booking.worker_id}`}
                className="mt-3 inline-block text-sm font-medium text-brand-700"
              >
                {t("customer.viewWorker")}
              </Link>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
