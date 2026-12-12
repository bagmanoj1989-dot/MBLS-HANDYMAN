import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getAdminBookings } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate, localized } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { AdminCancelBookingButton } from "@/components/admin/action-buttons";

export const metadata = { title: "Bookings" };

const FILTERS = ["all", "pending", "accepted", "in_progress", "completed", "cancelled"] as const;

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireRole("admin");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);
  const params = await searchParams;
  const status = FILTERS.includes((params.status ?? "all") as (typeof FILTERS)[number])
    ? (params.status ?? "all")
    : "all";

  const bookings = await getAdminBookings(status);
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
    <div className="mx-auto w-full max-w-6xl px-4 py-10">
      <PageHeader
        title={t("admin.bookingsTitle")}
        description={t("admin.bookingsHint")}
        action={
          <Link href="/dashboard/admin" className="btn btn-outline">
            {t("common.backToDashboard")}
          </Link>
        }
      />

      <div className="mb-6 flex flex-wrap gap-2">
        {FILTERS.map((filter) => (
          <Link
            key={filter}
            href={`/dashboard/admin/bookings?status=${filter}`}
            className={`btn btn-sm ${status === filter ? "btn-primary" : "btn-outline"}`}
          >
            {filter === "all" ? t("common.all") : t(`status.${filter}`)}
          </Link>
        ))}
      </div>

      {bookings.length === 0 ? (
        <Card>
          <EmptyState title={t("admin.noBookings")} description={t("admin.noBookingsHint")} />
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("admin.bookingCode")}</th>
                  <th>{t("admin.customer")}</th>
                  <th>{t("admin.worker")}</th>
                  <th>{t("admin.category")}</th>
                  <th>{t("common.date")}</th>
                  <th className="text-right">{t("common.total")}</th>
                  <th className="text-right">{t("admin.commission")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((booking: any) => (
                  <tr key={booking.id}>
                    <td className="font-mono text-xs">{booking.code}</td>
                    <td>{booking.customer?.full_name ?? "—"}</td>
                    <td>{booking.worker?.full_name ?? "—"}</td>
                    <td>{localized(locale, booking.category, "—")}</td>
                    <td className="whitespace-nowrap text-sm">
                      {booking.scheduled_date} · {booking.scheduled_slot}
                    </td>
                    <td className="text-right">{formatMoney(booking.total_amount)}</td>
                    <td className="text-right">{formatMoney(booking.commission_amount)}</td>
                    <td>
                      <StatusBadge status={booking.status} label={t(`status.${booking.status}`)} />
                    </td>
                    <td>
                      {["pending", "accepted"].includes(booking.status) ? (
                        <AdminCancelBookingButton bookingId={booking.id} labels={labels} />
                      ) : (
                        <span className="text-xs text-ink-400">—</span>
                      )}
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
