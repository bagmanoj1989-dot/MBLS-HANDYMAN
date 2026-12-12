import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getAdminRefunds } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { RefundReviewButtons } from "@/components/admin/action-buttons";

export const metadata = { title: "Refunds" };

export default async function AdminRefundsPage() {
  await requireRole("admin");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  const refunds = await getAdminRefunds();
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
        title={t("admin.refundsTitle")}
        description={t("admin.refundsHint")}
        action={
          <Link href="/dashboard/admin" className="btn btn-outline">
            {t("common.backToDashboard")}
          </Link>
        }
      />

      {refunds.length === 0 ? (
        <Card>
          <EmptyState title={t("admin.noRefunds")} description={t("admin.noRefundsHint")} />
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("common.date")}</th>
                  <th>{t("admin.bookingCode")}</th>
                  <th className="text-right">{t("common.amount")}</th>
                  <th>{t("admin.refundReason")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {refunds.map((refund: any) => (
                  <tr key={refund.id}>
                    <td className="whitespace-nowrap text-sm">
                      {new Date(refund.created_at).toLocaleDateString()}
                    </td>
                    <td className="font-mono text-xs">{refund.booking?.code ?? "—"}</td>
                    <td className="text-right">{formatMoney(refund.amount)}</td>
                    <td className="max-w-xs text-sm text-ink-600">{refund.reason ?? "—"}</td>
                    <td>
                      <StatusBadge status={refund.status} label={t(`status.${refund.status}`)} />
                    </td>
                    <td>
                      <RefundReviewButtons refundId={refund.id} status={refund.status} labels={labels} />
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
