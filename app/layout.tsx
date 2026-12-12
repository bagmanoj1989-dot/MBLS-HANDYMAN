import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PwaRegister } from "@/components/pwa-register";
import { getCurrentUser } from "@/lib/auth";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import { hasSupabaseEnv, publicSupabaseConfig } from "@/lib/supabase/config";
import { resolveAppUrl } from "@/lib/config/app-url";

const baseMetadata: Metadata = {
  title: {
    default: "MBLS — Multi Business Local Services",
    template: "%s · MBLS",
  },
  description:
    "MBLS (Multi Business Local Services) connects you with verified local handymen — plumbing, electrical, cleaning, AC repair, painting and more. Book online, pay securely, track every job.",
  applicationName: "MBLS",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  appleWebApp: { capable: true, title: "MBLS", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  openGraph: {
    title: "MBLS — Multi Business Local Services",
    description: "Verified local handymen, booked in minutes. Secure online payment and real-time job tracking.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#047561",
  viewportFit: "cover",
};

/**
 * Absolute URLs come from the deployment itself: an explicit NEXT_PUBLIC_APP_URL
 * when set, otherwise the public host the platform forwards for this request.
 */
export async function generateMetadata(): Promise<Metadata> {
  const base = await resolveAppUrl();
  return { ...baseMetadata, metadataBase: new URL(base) };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [locale, user] = await Promise.all([getLocale(), getCurrentUser()]);
  const t = (key: string) => translate(locale, key);
  const configured = hasSupabaseEnv();

  // Browser-safe Supabase config for the runtime. Values are read from the
  // server's environment at request time, so the image never bakes them in.
  const publicConfig = publicSupabaseConfig();
  const configScript = publicConfig
    ? `window.__MBLS_PUBLIC_CONFIG__=${JSON.stringify(publicConfig).replace(/</g, "\\u003c")};`
    : "";

  return (
    <html lang={locale === "bn" ? "bn" : "en"}>
      <body className="min-h-dvh bg-ink-50 text-ink-900 antialiased">
        {configScript ? (
          <script
            id="mbls-public-config"
            // JSON.stringify of two string values, with `<` escaped above.
            dangerouslySetInnerHTML={{ __html: configScript }}
          />
        ) : null}
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow"
        >
          {t("nav.home")}
        </a>

        <SiteHeader user={user} locale={locale} />

        {!configured ? (
          <div className="border-b border-amber-200 bg-amber-50">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-2.5 text-xs text-amber-900 sm:px-6 sm:text-sm">
              <span className="font-semibold">{t("setup.notReady")}</span>
              <span className="text-amber-800">{t("setup.desc")}</span>
              <Link href="/setup" className="font-semibold underline underline-offset-2">
                {t("setup.docs")}
              </Link>
            </div>
          </div>
        ) : null}

        <main id="main" className="mx-auto w-full max-w-6xl px-4 pb-20 pt-6 sm:px-6">
          {children}
        </main>

        <SiteFooter locale={locale} />
        <PwaRegister />
      </body>
    </html>
  );
}
