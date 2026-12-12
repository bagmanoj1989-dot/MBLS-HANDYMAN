import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getCustomerBookings } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate, localized } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const metadata = { title: "My bookings" };

export default async function CustomerBookingsPage() {
  const user = await requireRole("customer");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);
  const bookings = await getCustomerBookings(user.id);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10">
      <PageHeader
        title={t("customer.bookingHistory")}
        description={t("customer.bookingHistoryHint")}
        action={
          <Link href="/workers" className="btn btn-primary">
            {t("customer.bookService")}
          </Link>
        }
      />

      {bookings.length === 0 ? (
        <Card>
          <EmptyState
            title={t("customer.noBookings")}
            description={t("customer.noBookingsHint")}
            action={
              <Link href="/services" className="btn btn-primary">
                {t("customer.browseCategories")}
              </Link>
            }
          />
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("common.bookingCode")}</th>
                  <th>{t("common.service")}</th>
                  <th>{t("common.worker")}</th>
                  <th>{t("common.schedule")}</th>
                  <th>{t("common.amount")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("common.payment")}</th>
                  <th aria-label={t("common.actions")} />
                </tr>
              </thead>
              <tbody>
                {bookings.map((booking) => (
                  <tr key={booking.id}>
                    <td className="font-mono text-xs">{booking.code}</td>
                    <td>{localized(locale, booking.category, t("common.service"))}</td>
                    <td>{booking.worker?.full_name ?? t("common.worker")}</td>
                    <td className="whitespace-nowrap text-sm">
                      {booking.scheduled_date}
                      <br />
                      <span className="text-ink-500">{booking.scheduled_slot}</span>
                    </td>
                    <td>{formatMoney(booking.total_amount)}</td>
                    <td>
                      <StatusBadge status={booking.status} label={t(`status.${booking.status}`)} />
                    </td>
                    <td>
                      <StatusBadge
                        status={booking.payment_status}
                        label={t(`payStatus.${booking.payment_status}`)}
                      />
                    </td>
                    <td className="text-right">
                      <Link
                        href={`/dashboard/customer/bookings/${booking.id}`}
                        className="text-sm font-medium text-brand-700"
                      >
                        {t("common.view")}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
