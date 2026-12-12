import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getAdminStats, getCommissionPercent } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Admin dashboard" };

export default async function AdminDashboardPage() {
  await requireRole("admin");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  const [stats, commission] = await Promise.all([getAdminStats(), getCommissionPercent()]);
  const maxMonthly = Math.max(1, ...stats.monthlyRevenue.map((entry) => entry.amount));

  const cards = [
    { label: t("admin.grossBookings"), value: formatMoney(stats.grossBookings) },
    { label: t("admin.commissionRevenue"), value: formatMoney(stats.commissionRevenue) },
    { label: t("admin.payoutsReleased"), value: formatMoney(stats.payoutsReleased) },
    { label: t("admin.payoutsPending"), value: formatMoney(stats.payoutsPending) },
    { label: t("admin.refunded"), value: formatMoney(stats.refundedAmount) },
    { label: t("admin.totalBookings"), value: String(stats.totalBookings) },
    { label: t("admin.completedBookings"), value: String(stats.completedBookings) },
    { label: t("admin.customers"), value: String(stats.customers) },
    { label: t("admin.activeWorkers"), value: String(stats.activeWorkers) },
    { label: t("admin.pendingWorkers"), value: String(stats.pendingWorkers) },
    { label: t("admin.commissionRate"), value: `${commission}%` },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10">
      <PageHeader
        title={t("admin.title")}
        description={t("admin.hint")}
        action={
          <Link href="/dashboard/admin/settings" className="btn btn-outline">
            {t("admin.settings")}
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="card">
            <p className="text-xs uppercase tracking-wide text-ink-500">{card.label}</p>
            <p className="mt-2 text-xl font-semibold">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">{t("admin.monthlyRevenue")}</h2>
          {stats.monthlyRevenue.length === 0 ? (
            <p className="mt-3 text-sm text-ink-500">{t("admin.noRevenue")}</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {stats.monthlyRevenue.map((entry) => (
                <li key={entry.month}>
                  <div className="flex items-center justify-between text-sm">
                    <span>{entry.month}</span>
                    <span className="font-medium">{formatMoney(entry.amount)}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-ink-100">
                    <div
                      className="h-2 rounded-full bg-brand-600"
                      style={{ width: `${Math.round((entry.amount / maxMonthly) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">{t("admin.topCategories")}</h2>
          {stats.topCategories.length === 0 ? (
            <p className="mt-3 text-sm text-ink-500">{t("admin.noBookings")}</p>
          ) : (
            <table className="table mt-3">
              <thead>
                <tr>
                  <th>{t("admin.category")}</th>
                  <th className="text-right">{t("admin.bookings")}</th>
                </tr>
              </thead>
              <tbody>
                {stats.topCategories.map((category) => (
                  <tr key={category.name}>
                    <td>{category.name}</td>
                    <td className="text-right font-medium">{category.bookings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { href: "/dashboard/admin/workers", label: t("admin.workerApprovals") },
          { href: "/dashboard/admin/customers", label: t("admin.customerManagement") },
          { href: "/dashboard/admin/categories", label: t("admin.categories") },
          { href: "/dashboard/admin/bookings", label: t("admin.bookingsTitle") },
          { href: "/dashboard/admin/payments", label: t("admin.paymentsTitle") },
          { href: "/dashboard/admin/refunds", label: t("admin.refundsTitle") },
          { href: "/dashboard/admin/settings", label: t("admin.settings") },
          { href: "/dashboard/admin/audit", label: t("admin.auditLogs") },
        ].map((link) => (
          <Link key={link.href} href={link.href} className="card flex items-center justify-between">
            <span className="font-medium">{link.label}</span>
            <span aria-hidden>→</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
