import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getCommissionPercent } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";
import { Card, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { setCommissionAction } from "@/app/actions/admin";
import { paymentGatewayConfigured, getGatewayLabel } from "@/lib/payments/gateway";

export const metadata = { title: "Platform settings" };

export default async function AdminSettingsPage() {
  await requireRole("admin");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  const commission = await getCommissionPercent();
  const gatewayReady = paymentGatewayConfigured();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <PageHeader
        title={t("admin.settings")}
        description={t("admin.commissionDesc")}
        action={
          <Link href="/dashboard/admin" className="btn btn-outline">
            {t("common.backToDashboard")}
          </Link>
        }
      />

      <Card>
        <h2 className="text-lg font-semibold">{t("admin.commission")}</h2>
        <p className="mt-1 text-sm text-ink-500">{t("admin.commissionHint")}</p>
        <p className="mt-3 text-sm">
          {t("admin.currentCommission")}: <strong>{commission}%</strong> —{" "}
          {formatMoney(1000)} → {t("admin.commission")} {formatMoney((1000 * commission) / 100)}
        </p>
        <ActionForm action={setCommissionAction} className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label className="label" htmlFor="commissionPercent">
              {t("admin.commissionPercent")}
            </label>
            <input
              id="commissionPercent"
              name="commissionPercent"
              type="number"
              min={0}
              max={50}
              step="0.5"
              defaultValue={commission}
              className="input w-32"
              required
            />
          </div>
          <SubmitButton className="btn btn-primary">{t("common.save")}</SubmitButton>
        </ActionForm>
      </Card>

      <Card className="mt-6">
        <h2 className="text-lg font-semibold">{t("setup.paymentTitle")}</h2>
        <p className="mt-1 text-sm text-ink-500">{t("setup.paymentDesc")}</p>
        <p className="mt-3 text-sm">
          {t("admin.gateway")}: <strong>{getGatewayLabel()}</strong>{" "}
          <span className={`badge ${gatewayReady ? "badge-success" : "badge-warning"}`}>
            {gatewayReady ? t("common.configured") : t("common.notConfigured")}
          </span>
        </p>
        <p className="mt-2 text-xs text-ink-500">{t("admin.webhookHint")}</p>
      </Card>
    </div>
  );
}
