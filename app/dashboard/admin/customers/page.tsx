import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getAdminCustomers } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { CustomerBlockButton } from "@/components/admin/action-buttons";

export const metadata = { title: "Customers" };

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireRole("admin");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);
  const params = await searchParams;
  const q = (params.q ?? "").trim();

  const customers = await getAdminCustomers(q);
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
        title={t("admin.customerManagement")}
        description={t("admin.customerHint")}
        action={
          <Link href="/dashboard/admin" className="btn btn-outline">
            {t("common.backToDashboard")}
          </Link>
        }
      />

      <form className="mb-6 flex flex-wrap gap-2" action="/dashboard/admin/customers">
        <input
          name="q"
          defaultValue={q}
          className="input max-w-xs"
          placeholder={t("admin.searchCustomers")}
          aria-label={t("admin.searchCustomers")}
        />
        <button type="submit" className="btn btn-primary">
          {t("common.search")}
        </button>
      </form>

      {customers.length === 0 ? (
        <Card>
          <EmptyState title={t("admin.noCustomers")} description={t("admin.noCustomersHint")} />
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("auth.fullName")}</th>
                  <th>{t("auth.phone")}</th>
                  <th>{t("auth.email")}</th>
                  <th>{t("admin.bookings")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer: any) => {
                  const bookingCount = Array.isArray(customer.bookings)
                    ? Number(customer.bookings[0]?.count ?? 0)
                    : 0;
                  return (
                    <tr key={customer.id}>
                      <td className="font-medium">{customer.full_name ?? "—"}</td>
                      <td>{customer.phone ?? "—"}</td>
                      <td className="text-sm text-ink-600">{customer.email ?? "—"}</td>
                      <td>{bookingCount}</td>
                      <td>
                        <span className={`badge ${customer.is_blocked ? "badge-danger" : "badge-success"}`}>
                          {customer.is_blocked ? t("admin.blocked") : t("admin.active")}
                        </span>
                      </td>
                      <td>
                        <CustomerBlockButton
                          customerId={customer.id}
                          blocked={Boolean(customer.is_blocked)}
                          labels={labels}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
