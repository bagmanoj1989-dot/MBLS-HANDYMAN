import Link from "next/link";
import { signOutAction } from "@/app/actions/auth";
import { LanguageSwitcher } from "./language-switcher";
import { dashboardPathFor } from "@/lib/auth";
import { translate, type Locale } from "@/lib/i18n/dictionary";
import type { SessionUser } from "@/lib/types";

function Logo() {
  return (
    <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-700 text-sm font-black tracking-tight text-white shadow-sm">
      M
    </span>
  );
}

export function SiteHeader({ user, locale }: { user: SessionUser | null; locale: Locale }) {
  const t = (key: string) => translate(locale, key);
  const dashboard = user ? dashboardPathFor(user.role) : "/login";

  const nav = [
    { href: "/services", label: t("nav.services") },
    { href: "/workers", label: t("nav.workers") },
    { href: "/#how", label: t("nav.how") },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-ink-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2" aria-label="MBLS home">
          <Logo />
          <span className="leading-tight">
            <span className="block text-base font-extrabold tracking-tight text-ink-900">{t("brand.name")}</span>
            <span className="hidden text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-400 sm:block">
              {t("brand.long")}
            </span>
          </span>
        </Link>

        <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Main">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="nav-link">
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <LanguageSwitcher locale={locale} />

          {user ? (
            <div className="hidden items-center gap-2 md:flex">
              <Link href={dashboard} className="btn btn-secondary btn-sm">
                {t("nav.dashboard")}
              </Link>
              <form action={signOutAction}>
                <button type="submit" className="btn btn-ghost btn-sm">
                  {t("nav.logout")}
                </button>
              </form>
            </div>
          ) : (
            <div className="hidden items-center gap-2 md:flex">
              <Link href="/login" className="btn btn-ghost btn-sm">
                {t("nav.login")}
              </Link>
              <Link href="/register" className="btn btn-primary btn-sm">
                {t("nav.register")}
              </Link>
            </div>
          )}

          <details className="relative md:hidden">
            <summary
              className="btn btn-secondary btn-sm list-none"
              aria-label="Menu"
            >
              ☰
            </summary>
            <div className="absolute right-0 top-11 w-60 rounded-xl border border-ink-200 bg-white p-2 shadow-lg">
              {nav.map((item) => (
                <Link key={item.href} href={item.href} className="side-link">
                  {item.label}
                </Link>
              ))}
              <div className="divider my-2" />
              {user ? (
                <>
                  <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-ink-400">
                    {user.fullName}
                  </p>
                  <Link href={dashboard} className="side-link">
                    {t("nav.dashboard")}
                  </Link>
                  <form action={signOutAction}>
                    <button type="submit" className="side-link w-full text-left">
                      {t("nav.logout")}
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <Link href="/login" className="side-link">
                    {t("nav.login")}
                  </Link>
                  <Link href="/register" className="side-link">
                    {t("nav.register")}
                  </Link>
                </>
              )}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
