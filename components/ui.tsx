import type { ReactNode } from "react";
import Link from "next/link";
import { statusTone } from "@/lib/booking";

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
  actionHref,
  actionLabel,
}: {
  title: string;
  description?: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-ink-300 bg-ink-50/60 p-8 text-center">
      <p className="font-semibold text-ink-800">{title}</p>
      {description ? <p className="mx-auto mt-1 max-w-md text-sm text-ink-500">{description}</p> : null}
      {actionHref && actionLabel ? (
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
