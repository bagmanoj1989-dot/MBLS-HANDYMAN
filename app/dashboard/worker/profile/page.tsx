import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getBankAccount, getWorkerProfile } from "@/lib/queries";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import { Alert, Card, PageHeader, StatusBadge } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { saveBankAccountAction, saveWorkerProfileAction } from "@/app/actions/worker";

export const metadata = { title: "Worker profile" };

export default async function WorkerProfilePage() {
  const user = await requireRole("worker");
  const locale = await getLocale();
  const t = (key: string) => translate(locale, key);

  const [profile, bank] = await Promise.all([getWorkerProfile(user.id), getBankAccount(user.id)]);
  const status = profile?.status ?? "pending";

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10">
      <PageHeader
        title={t("worker.profileTitle")}
        description={t("worker.profileHint")}
        action={
          <Link href="/dashboard/worker" className="btn btn-outline">
            {t("common.backToDashboard")}
          </Link>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <span className="text-sm text-ink-500">{t("worker.verification")}:</span>
        <StatusBadge status={status} label={t(`workerStatus.${status}`)} />
        {profile?.rejection_reason ? (
          <span className="text-sm text-red-700">{profile.rejection_reason}</span>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">{t("worker.publicProfile")}</h2>
          <ActionForm action={saveWorkerProfileAction} className="mt-4 space-y-3">
            <div>
              <label className="label" htmlFor="fullName">
                {t("auth.fullName")}
              </label>
              <input
                id="fullName"
                name="fullName"
                className="input"
                defaultValue={profile?.profile?.full_name ?? user.fullName ?? ""}
                maxLength={120}
              />
            </div>
            <div>
              <label className="label" htmlFor="bio">
                {t("worker.bio")}
              </label>
              <textarea
                id="bio"
                name="bio"
                className="input min-h-24"
                defaultValue={profile?.bio_en ?? ""}
                maxLength={1000}
              />
            </div>
            <div>
              <label className="label" htmlFor="skills">
                {t("worker.skills")}
              </label>
              <input
                id="skills"
                name="skills"
                className="input"
                defaultValue={(profile?.skills ?? []).join(", ")}
                placeholder={t("worker.skillsPlaceholder")}
                maxLength={300}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="city">
                  {t("worker.city")}
                </label>
                <input id="city" name="city" className="input" defaultValue={profile?.city ?? ""} maxLength={60} />
              </div>
              <div>
                <label className="label" htmlFor="area">
                  {t("worker.area")}
                </label>
                <input id="area" name="area" className="input" defaultValue={profile?.area ?? ""} maxLength={60} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="label" htmlFor="experienceYears">
                  {t("worker.experience")}
                </label>
                <input
                  id="experienceYears"
                  name="experienceYears"
                  type="number"
                  min={0}
                  max={60}
                  className="input"
                  defaultValue={profile?.experience_years ?? 0}
                />
              </div>
              <div>
                <label className="label" htmlFor="hourlyRate">
                  {t("worker.hourlyRate")}
                </label>
                <input
                  id="hourlyRate"
                  name="hourlyRate"
                  type="number"
                  min={0}
                  step="0.01"
                  className="input"
                  defaultValue={Number(profile?.hourly_rate ?? 0)}
                />
              </div>
              <div>
                <label className="label" htmlFor="serviceRadiusKm">
                  {t("worker.radius")}
                </label>
                <input
                  id="serviceRadiusKm"
                  name="serviceRadiusKm"
                  type="number"
                  min={1}
                  max={100}
                  className="input"
                  defaultValue={profile?.service_radius_km ?? 10}
                />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="nidNumber">
                {t("worker.nid")}
              </label>
              <input
                id="nidNumber"
                name="nidNumber"
                className="input"
                inputMode="numeric"
                defaultValue={profile?.nid_number ?? ""}
                maxLength={13}
              />
              <p className="mt-1 text-xs text-ink-500">{t("worker.nidHint")}</p>
            </div>
            <SubmitButton className="btn btn-primary w-full">{t("common.save")}</SubmitButton>
          </ActionForm>
        </Card>

        <div className="space-y-6">
          <Card>
            <h2 className="text-lg font-semibold">{t("worker.bankDetails")}</h2>
            {bank ? (
              <p className="mt-2 text-sm text-ink-600">
                {bank.bank_name} · •••• {bank.account_number_last4} ·{" "}
                {bank.is_verified ? t("worker.bankVerified") : t("worker.bankPending")}
              </p>
            ) : (
              <p className="mt-2 text-sm text-ink-600">{t("worker.bankMissing")}</p>
            )}
            <ActionForm action={saveBankAccountAction} className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="accountHolderName">
                  {t("worker.accountHolder")}
                </label>
                <input
                  id="accountHolderName"
                  name="accountHolderName"
                  className="input"
                  defaultValue={bank?.account_holder_name ?? ""}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="accountNumber">
                  {t("worker.accountNumber")}
                </label>
                <input
                  id="accountNumber"
                  name="accountNumber"
                  className="input"
                  inputMode="numeric"
                  pattern="\d{8,20}"
                  placeholder={bank ? t("worker.accountNumberReenter") : ""}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="bankName">
                    {t("worker.bankName")}
                  </label>
                  <input id="bankName" name="bankName" className="input" defaultValue={bank?.bank_name ?? ""} required />
                </div>
                <div>
                  <label className="label" htmlFor="branchName">
                    {t("worker.branch")}
                  </label>
                  <input id="branchName" name="branchName" className="input" defaultValue={bank?.branch_name ?? ""} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="routingNumber">
                    {t("worker.routing")}
                  </label>
                  <input
                    id="routingNumber"
                    name="routingNumber"
                    className="input"
                    inputMode="numeric"
                    defaultValue={bank?.routing_number ?? ""}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="accountType">
                    {t("worker.accountType")}
                  </label>
                  <select id="accountType" name="accountType" className="input" defaultValue={bank?.account_type ?? "savings"}>
                    <option value="savings">{t("worker.savings")}</option>
                    <option value="current">{t("worker.current")}</option>
                  </select>
                </div>
              </div>
              <SubmitButton className="btn btn-primary w-full">{t("worker.saveBank")}</SubmitButton>
            </ActionForm>
          </Card>

          <Alert tone="info">{t("worker.bankSecurityNote")}</Alert>
        </div>
      </div>
    </div>
  );
}
