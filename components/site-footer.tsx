import Link from "next/link";
import { translate, type Locale } from "@/lib/i18n/dictionary";

export function SiteFooter({ locale }: { locale: Locale }) {
  const t = (key: string) => translate(locale, key);
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-ink-200 bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-700 text-xs font-black text-white">M</span>
            <span className="font-extrabold tracking-tight">{t("brand.name")}</span>
          </div>
          <p className="mt-3 max-w-sm text-sm text-ink-500">{t("brand.tagline")}</p>
          <p className="mt-2 max-w-sm text-xs text-ink-400">{t("brand.subtitle")}</p>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-ink-400">{t("nav.services")}</p>
          <ul className="mt-3 space-y-2 text-sm text-ink-600">
            <li>
              <Link href="/services" className="hover:text-brand-700">
                {t("landing.browseAll")}
              </Link>
            </li>
            <li>
              <Link href="/workers" className="hover:text-brand-700">
                {t("nav.workers")}
              </Link>
            </li>
            <li>
              <Link href="/bookings" className="hover:text-brand-700">
                {t("customer.myBookings")}
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-ink-400">{t("nav.dashboard")}</p>
          <ul className="mt-3 space-y-2 text-sm text-ink-600">
            <li>
              <Link href="/dashboard/customer" className="hover:text-brand-700">
                {t("customer.dashboardTitle")}
              </Link>
            </li>
            <li>
              <Link href="/dashboard/worker" className="hover:text-brand-700">
                {t("worker.dashboardTitle")}
              </Link>
            </li>
            <li>
              <Link href="/dashboard/admin" className="hover:text-brand-700">
                {t("admin.dashboardTitle")}
              </Link>
            </li>
            <li>
              <Link href="/register?role=worker" className="hover:text-brand-700">
                {t("landing.ctaWorker")}
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-ink-100">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-4 text-xs text-ink-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            © {year} {t("brand.long")} ({t("brand.name")}). {t("auth.terms")}
          </p>
          <p>{t("brand.tagline")}</p>
        </div>
      </div>
    </footer>
  );
}
