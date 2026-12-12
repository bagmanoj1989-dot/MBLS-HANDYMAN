import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getAdminWorkers } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { BankVerifyButton, WorkerReviewButtons } from "@/components/admin/action-buttons";

export const metadata = { title: "Worker approvals" };

const FILTERS = ["pending", "approved", "rejected", "suspended", "all"] as const;

export default async function AdminWorkersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireRole("admin");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);
  const params = await searchParams;
  const status = FILTERS.includes((params.status ?? "pending") as (typeof FILTERS)[number])
    ? (params.status ?? "pending")
    : "pending";

  const workers = await getAdminWorkers(status);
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
        title={t("admin.workerApprovals")}
        description={t("admin.workerApprovalsHint")}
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
            href={`/dashboard/admin/workers?status=${filter}`}
            className={`btn btn-sm ${status === filter ? "btn-primary" : "btn-outline"}`}
          >
            {t(`workerStatus.${filter}`) !== `workerStatus.${filter}` ? t(`workerStatus.${filter}`) : t("common.all")}
          </Link>
        ))}
      </div>

      {workers.length === 0 ? (
        <Card>
          <EmptyState title={t("admin.noWorkers")} description={t("admin.noWorkersHint")} />
        </Card>
      ) : (
        <div className="space-y-4">
          {workers.map((worker) => {
            const bank = worker.bank?.[0];
            return (
              <Card key={worker.id}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold">
                      {worker.profile?.full_name ?? "—"}{" "}
                      <StatusBadge status={worker.status} label={t(`workerStatus.${worker.status}`)} />
                    </p>
                    <p className="text-sm text-ink-500">
                      {worker.profile?.phone ?? "—"} · {worker.profile?.email ?? "—"}
                    </p>
                    <p className="mt-2 text-sm text-ink-600">
                      {[worker.city, worker.area].filter(Boolean).join(", ") || t("admin.noLocation")} ·{" "}
                      {worker.experience_years} {t("worker.years")} · {worker.service_radius_km} km
                    </p>
                    <p className="mt-1 text-sm text-ink-600">
                      {(worker.skills ?? []).join(", ") || t("admin.noSkills")}
                    </p>
                    {worker.bio_en ? <p className="mt-2 max-w-xl text-sm text-ink-500">{worker.bio_en}</p> : null}
                    {worker.nid_number ? (
                      <p className="mt-1 text-xs text-ink-400">
                        {t("worker.nid")}: {worker.nid_number}
                      </p>
                    ) : null}
                  </div>
                  <div className="text-right text-sm">
                    <p className="font-medium">
                      {t("admin.rating")}: {Number(worker.rating_avg).toFixed(1)} ({worker.rating_count})
                    </p>
                    <p className="text-ink-500">
                      {t("worker.jobsDone")}: {worker.jobs_completed}
                    </p>
                    {bank ? (
                      <p className="mt-1 text-ink-600">
                        {bank.bank_name} · •••• {bank.account_number_last4} ·{" "}
                        <span className={bank.is_verified ? "text-brand-700" : "text-amber-700"}>
                          {bank.is_verified ? t("admin.bankVerified") : t("admin.bankUnverified")}
                        </span>
                      </p>
                    ) : (
                      <p className="mt-1 text-ink-500">{t("worker.bankMissing")}</p>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <WorkerReviewButtons workerId={worker.id} status={worker.status} labels={labels} />
                  {bank ? <BankVerifyButton workerId={worker.id} verified={bank.is_verified} labels={labels} /> : null}
                </div>
                {worker.rejection_reason ? (
                  <p className="mt-2 text-sm text-red-700">
                    {t("admin.reason")}: {worker.rejection_reason}
                  </p>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
