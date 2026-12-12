import type { ReactNode } from "react";
import Link from "next/link";
import { statusTone } from "@/lib/booking";
import { translate, type Locale } from "@/lib/i18n/dictionary";
import { formatMoney } from "@/lib/money";

const TONE_CLASS: Record<string, string> = {
  neutral: "badge-neutral",
  brand: "badge-brand",
  success: "badge-brand",
  info: "badge-info",
  warning: "badge-warn",
  danger: "badge-danger",
};

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "brand" | "success" | "info" | "warning" | "danger";
}) {
  return <span className={`badge ${TONE_CLASS[tone] ?? "badge-neutral"}`}>{children}</span>;
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const tone = statusTone(status);
  return <Badge tone={tone === "warning" ? "warning" : tone}>{label ?? status.replace(/_/g, " ")}</Badge>;
}

export function Card({
  children,
  className = "",
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "article" | "li";
}) {
  return (
    <Tag className={`rounded-2xl border border-ink-200 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${className}`}>
      {children}
    </Tag>
  );
}

export function PageHeader({
  title,
  description,
  subtitle,
  action,
}: {
  title: string;
  description?: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  const caption = description ?? subtitle;
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">{title}</h1>
        {caption ? <p className="mt-1 text-sm text-ink-500">{caption}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function CategoryCard({
  href,
  icon,
  title,
  meta,
  price,
}: {
  href: string;
  icon?: string | null;
  title: string;
  meta?: string;
  price?: string;
}) {
  return (
    <Link
      href={href}
      className="group rounded-2xl border border-ink-200 bg-white p-4 transition hover:border-brand-300 hover:shadow-sm"
    >
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-xl" aria-hidden="true">
        {icon ?? "🛠️"}
      </span>
      <p className="mt-3 truncate font-semibold text-ink-900 group-hover:text-brand-700">{title}</p>
      {meta ? <p className="mt-0.5 text-xs text-ink-500">{meta}</p> : null}
      {price ? <p className="mt-2 text-sm font-semibold text-brand-700">{price}</p> : null}
    </Link>
  );
}

/** Shape accepted by WorkerCard; compatible with the worker_directory query. */
export type WorkerCardData = {
  id: string;
  full_name: string | null;
  avatar_url?: string | null;
  bio_en?: string | null;
  bio_bn?: string | null;
  city?: string | null;
  area?: string | null;
  rating_avg?: number;
  rating_count?: number;
  jobs_completed?: number;
  hourly_rate?: number;
  min_price?: number;
  category_names?: string[];
};

export function WorkerCard({ worker, locale }: { worker: WorkerCardData; locale: Locale }) {
  const name = worker.full_name?.trim() || translate(locale, "worker.unnamed");
  const place = [worker.area, worker.city].filter(Boolean).join(", ");
  const fromPrice = worker.min_price ?? worker.hourly_rate ?? 0;
  const services = (worker.category_names ?? []).slice(0, 3);

  return (
    <Link
      href={`/workers/${worker.id}`}
      className="flex h-full flex-col rounded-2xl border border-ink-200 bg-white p-4 transition hover:border-brand-300 hover:shadow-sm"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-100 text-sm font-bold text-brand-700">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink-900">{name}</p>
          <p className="truncate text-xs text-ink-500">{place || translate(locale, "common.notProvided")}</p>
        </div>
      </div>

      <div className="mt-3">
        <Stars rating={Number(worker.rating_avg ?? 0)} count={worker.rating_count ?? 0} />
      </div>

      {services.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1">
          {services.map((service) => (
            <span key={service} className="badge badge-neutral">
              {service}
            </span>
          ))}
        </div>
      ) : null}

      <p className="mt-auto pt-3 text-sm font-semibold text-brand-700">
        {translate(locale, "common.from")} {formatMoney(fromPrice, locale)}
      </p>
    </Link>
  );
}

export function SectionHeading({
  title,
  subtitle,
  action,
  level = 2,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  level?: 1 | 2 | 3;
}) {
  const Heading = (`h${level}` as unknown) as "h1";
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <Heading className={level === 1 ? "text-2xl font-bold tracking-tight sm:text-3xl" : "text-lg font-bold tracking-tight"}>
          {title}
        </Heading>
        {subtitle ? <p className="mt-1 text-sm text-ink-500">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "brand" | "warn" | "danger";
}) {
  const toneClass =
    tone === "brand" ? "text-brand-700" : tone === "warn" ? "text-amber-600" : tone === "danger" ? "text-red-600" : "";
  return (
    <div className="rounded-2xl border border-ink-200 bg-white p-4">
      <p className="stat-label">{label}</p>
      <p className={`stat-value mt-1 ${toneClass}`}>{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-500">{hint}</p> : null}
    </div>
  );
}

export function Alert({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "success" | "warning" | "danger";
  title?: string;
  children?: ReactNode;
}) {
  const cls =
    tone === "success"
      ? "alert-success"
      : tone === "warning"
        ? "alert-warn"
        : tone === "danger"
          ? "alert-danger"
          : "alert-info";
  return (
    <div className={`alert ${cls}`} role={tone === "danger" ? "alert" : "status"}>
      {title ? <p className="font-semibold">{title}</p> : null}
      {children ? <div className={title ? "mt-1" : ""}>{children}</div> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  actionHref,
  actionLabel,
}: {
  title: string;
  description?: string;
  /** Arbitrary call to action, e.g. a Link or a button. */
  action?: ReactNode;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-ink-300 bg-ink-50/60 p-8 text-center">
      <p className="font-semibold text-ink-800">{title}</p>
      {description ? <p className="mx-auto mt-1 max-w-md text-sm text-ink-500">{description}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
      {!action && actionHref && actionLabel ? (
        <Link href={actionHref} className="btn btn-primary btn-sm mt-4">
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}

export function Stars({ rating, count }: { rating: number; count?: number }) {
  const rounded = Math.round((Number(rating) || 0) * 2) / 2;
  return (
    <span className="inline-flex items-center gap-1 text-sm text-amber-500" aria-label={`${rating} / 5`}>
      <span aria-hidden="true">
        {[1, 2, 3, 4, 5].map((star) => (
          <span key={star}>{rounded >= star ? "★" : rounded >= star - 0.5 ? "⯪" : "☆"}</span>
        ))}
      </span>
      <span className="font-semibold text-ink-700">{(Number(rating) || 0).toFixed(1)}</span>
      {typeof count === "number" ? <span className="text-ink-400">({count})</span> : null}
    </span>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && !error ? <p className="hint">{hint}</p> : null}
      {error ? <p className="mt-1 text-xs font-medium text-red-600">{error}</p> : null}
    </div>
  );
}

export function KeyValue({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <span className="text-ink-500">{label}</span>
      <span className="text-right font-medium text-ink-900">{value}</span>
    </div>
  );
}

export function ProgressBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-ink-100" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
    </div>
  );
}
