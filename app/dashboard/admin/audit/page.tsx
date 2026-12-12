import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getAuditLogs } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Audit logs" };

export default async function AdminAuditPage() {
  await requireRole("admin");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  const logs = await getAuditLogs(150);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10">
      <PageHeader
        title={t("admin.auditLogs")}
        description={t("admin.auditHint")}
        action={
          <Link href="/dashboard/admin" className="btn btn-outline">
            {t("common.backToDashboard")}
          </Link>
        }
      />

      {logs.length === 0 ? (
        <Card>
          <EmptyState title={t("admin.noAudit")} description={t("admin.noAuditHint")} />
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("admin.when")}</th>
                  <th>{t("admin.auditActor")}</th>
                  <th>{t("admin.auditAction")}</th>
                  <th>{t("admin.auditEntity")}</th>
                  <th>{t("admin.details")}</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap text-xs text-ink-500">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="text-xs">
                      <span className="badge badge-muted">{log.actor_role ?? "system"}</span>
                      <span className="ml-2 font-mono text-[11px] text-ink-400">
                        {(log.actor_id ?? "—").slice(0, 8)}
                      </span>
                    </td>
                    <td className="font-medium">{log.action}</td>
                    <td className="text-xs text-ink-600">
                      {log.entity_type}
                      {log.entity_id ? (
                        <span className="ml-1 font-mono text-[11px] text-ink-400">
                          {log.entity_id.slice(0, 8)}
                        </span>
                      ) : null}
                    </td>
                    <td className="max-w-md text-xs text-ink-500">
                      {log.metadata ? JSON.stringify(log.metadata).slice(0, 160) : "—"}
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
