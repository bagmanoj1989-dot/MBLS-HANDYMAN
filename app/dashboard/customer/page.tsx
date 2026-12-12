import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getCustomerBookings } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate, localized } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { isActiveStatus } from "@/lib/booking";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const metadata = { title: "Customer dashboard" };

export default async function CustomerDashboardPage() {
  const user = await requireRole("customer");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  const bookings = await getCustomerBookings(user.id);
  const active = bookings.filter((b) => isActiveStatus(b.status));
  const completed = bookings.filter((b) => b.status === "completed");
  const spent = bookings
    .filter((b) => b.payment_status === "paid")
    .reduce((sum, b) => sum + Number(b.total_amount), 0);
  const unpaid = bookings.filter((b) => b.payment_status === "unpaid" && isActiveStatus(b.status));

  const stats = [
    { label: t("customer.activeBookings"), value: String(active.length) },
    { label: t("customer.completedJobs"), value: String(completed.length) },
    { label: t("customer.totalSpent"), value: formatMoney(spent) },
    { label: t("customer.awaitingPayment"), value: String(unpaid.length) },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10">
      <PageHeader
        title={`${t("customer.welcome")}, ${user.fullName || t("common.customer")}`}
        description={t("customer.dashboardHint")}
        action={
          <Link href="/workers" className="btn btn-primary">
            {t("customer.bookService")}
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="card">
            <p className="text-xs uppercase tracking-wide text-ink-500">{stat.label}</p>
            <p className="mt-2 text-2xl font-semibold text-ink-900">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{t("customer.upcoming")}</h2>
            <Link href="/dashboard/customer/bookings" className="text-sm font-medium text-brand-700">
              {t("customer.viewAll")}
            </Link>
          </div>
          {active.length === 0 ? (
            <EmptyState
              title={t("customer.noActive")}
              description={t("customer.noActiveHint")}
              action={
                <Link href="/services" className="btn btn-outline">
                  {t("nav.services")}
                </Link>
              }
            />
          ) : (
            <ul className="mt-4 divide-y divide-ink-100">
              {active.slice(0, 5).map((booking) => (
                <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">
                      {localized(locale, booking.category, t("common.service"))} ·{" "}
                      {booking.worker?.full_name ?? t("common.worker")}
                    </p>
                    <p className="text-sm text-ink-500">
                      {booking.scheduled_date} · {booking.scheduled_slot}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={booking.status} label={t(`status.${booking.status}`)} />
                    <Link
                      href={`/dashboard/customer/bookings/${booking.id}`}
                      className="text-sm font-medium text-brand-700"
                    >
                      {t("common.view")}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">{t("customer.quickLinks")}</h2>
          <ul className="mt-4 space-y-2 text-sm">
            <li>
              <Link href="/dashboard/customer/bookings" className="flex justify-between py-2">
                <span>{t("nav.bookings")}</span>
                <span aria-hidden>→</span>
              </Link>
            </li>
            <li>
              <Link href="/dashboard/customer/payments" className="flex justify-between py-2">
                <span>{t("customer.paymentHistory")}</span>
                <span aria-hidden>→</span>
              </Link>
            </li>
            <li>
              <Link href="/services" className="flex justify-between py-2">
                <span>{t("nav.services")}</span>
                <span aria-hidden>→</span>
              </Link>
            </li>
            <li>
              <Link href="/workers" className="flex justify-between py-2">
                <span>{t("nav.workers")}</span>
                <span aria-hidden>→</span>
              </Link>
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
