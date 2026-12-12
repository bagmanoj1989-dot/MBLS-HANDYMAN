/**
 * Money helpers. Every monetary value in MBLS is stored in INR with 2 decimals.
 * These functions are pure so they can be unit tested without a database.
 */

export const CURRENCY = "INR";
export const CURRENCY_SYMBOL = "₹";
export const DEFAULT_COMMISSION_PERCENT = 15;
export const MIN_COMMISSION_PERCENT = 0;
export const MAX_COMMISSION_PERCENT = 50;

/** Round to 2 decimals without binary floating point surprises. */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Convert a rupee amount to integer paise (the smallest unit).
 * Razorpay requires amounts in paise.
 */
export function toMinorUnits(value: number): number {
  return Math.round(roundMoney(value) * 100);
}

export function fromMinorUnits(minor: number): number {
  return roundMoney(minor / 100);
}

/** @deprecated legacy name kept for existing imports; paise == minor units. */
export const toPoisha = toMinorUnits;
/** @deprecated legacy name kept for existing imports; paise == minor units. */
export const fromPoisha = fromMinorUnits;

export function clampCommissionPercent(percent: number): number {
  if (!Number.isFinite(percent)) return DEFAULT_COMMISSION_PERCENT;
  return Math.min(MAX_COMMISSION_PERCENT, Math.max(MIN_COMMISSION_PERCENT, roundMoney(percent)));
}

export type MoneySplit = {
  /** What the customer is charged. */
  amount: number;
  /** MBLS commission withheld from the worker payout. */
  commissionAmount: number;
  /** What the worker receives. */
  workerPayout: number;
  commissionPercent: number;
  /** Aliases kept so call sites can read either naming. */
  total: number;
  commission: number;
  payout: number;
};

/**
 * Split a service price into MBLS commission and worker payout.
 * The customer pays the full service price; commission is withheld from the payout.
 */
export function computeCommission(amount: number, commissionPercent: number): MoneySplit {
  const total = roundMoney(Math.max(0, amount));
  const percent = clampCommissionPercent(commissionPercent);
  const commission = roundMoney((toMinorUnits(total) * percent) / 100 / 100);
  const payout = roundMoney(total - commission);
  return {
    amount: total,
    commissionAmount: commission,
    workerPayout: payout,
    commissionPercent: percent,
    total,
    commission,
    payout,
  };
}

/** Guard against a payment amount that does not match the booking. */
export function amountsMatch(expected: number, received: number, toleranceMinor = 1): boolean {
  return Math.abs(toMinorUnits(expected) - toMinorUnits(received)) <= toleranceMinor;
}

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

function toBengaliDigits(input: string): string {
  return input.replace(/[0-9]/g, (digit) => BN_DIGITS[Number(digit)]);
}

function groupThousands(intPart: string, separator: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

export function formatMoney(amount: number, locale: "en" | "bn" = "en"): string {
  const value = roundMoney(Number.isFinite(amount) ? amount : 0);
  const negative = value < 0;
  const [intPart, decPart] = Math.abs(value).toFixed(2).split(".");
  const grouped = groupThousands(intPart, ",");
  if (locale === "bn") {
    const text = `${CURRENCY_SYMBOL}${toBengaliDigits(grouped)}.${toBengaliDigits(decPart)}`;
    return negative ? `-${text}` : text;
  }
  return `${negative ? "-" : ""}${CURRENCY_SYMBOL}${grouped}.${decPart}`;
}

/** Compact form for dashboards: ₹12.5K */
export function formatMoneyCompact(amount: number, locale: "en" | "bn" = "en"): string {
  const value = roundMoney(amount);
  const abs = Math.abs(value);
  const trim = (text: string) => text.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  if (abs >= 1_000_000) return `${trim(formatMoney(value / 1_000_000, locale))}M`;
  if (abs >= 1_000) return `${trim(formatMoney(value / 1_000, locale))}K`;
  return formatMoney(value, locale);
}

export function sumMoney(values: number[]): number {
  return roundMoney(values.reduce((acc, value) => acc + (Number.isFinite(value) ? value : 0), 0));
}
