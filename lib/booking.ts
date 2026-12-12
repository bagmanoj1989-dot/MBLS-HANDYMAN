/**
 * Booking lifecycle rules. Pure functions shared by UI and server actions so the
 * worker dashboard, admin console and API can never disagree about what is allowed.
 */

export type BookingStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "in_progress"
  | "completed"
  | "cancelled";

export type PaymentStatus = "unpaid" | "pending" | "paid" | "failed" | "refunded" | "partially_refunded";

export type WorkerStatus = "pending" | "approved" | "rejected" | "suspended";

export type PayoutStatus = "pending" | "released" | "failed";

const TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  pending: ["accepted", "rejected", "cancelled"],
  accepted: ["in_progress", "cancelled", "completed"],
  in_progress: ["completed", "cancelled"],
  completed: [],
  rejected: [],
  cancelled: [],
};

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  if (from === to) return false;
  return (TRANSITIONS[from] ?? []).includes(to);
}

export function isTerminalStatus(status: BookingStatus): boolean {
  return (TRANSITIONS[status] ?? []).length === 0;
}

export function isActiveStatus(status: BookingStatus): boolean {
  return status === "pending" || status === "accepted" || status === "in_progress";
}

/** Worker-facing buttons for a job. */
export function workerActions(status: BookingStatus): BookingStatus[] {
  return TRANSITIONS[status] ?? [];
}

/** Customer-facing buttons for a booking. */
export function customerActions(status: BookingStatus, payment: PaymentStatus): BookingStatus[] {
  const actions: BookingStatus[] = [];
  if (status === "pending" || status === "accepted") actions.push("cancelled");
  return payment === "paid" && status !== "cancelled" ? actions : actions;
}

/**
 * A payout may only be released when the customer's money is verified as received
 * AND the job has actually been completed.
 */
export function payoutEligible(input: {
  bookingStatus: BookingStatus;
  paymentStatus: PaymentStatus;
  payoutStatus?: PayoutStatus | null;
}): boolean {
  if (input.payoutStatus === "released") return false;
  return input.bookingStatus === "completed" && input.paymentStatus === "paid";
}

/** Reviews are only allowed for completed, paid bookings. */
export function canReview(input: {
  bookingStatus: BookingStatus;
  paymentStatus: PaymentStatus;
  alreadyReviewed: boolean;
}): boolean {
  return (
    input.bookingStatus === "completed" && input.paymentStatus === "paid" && !input.alreadyReviewed
  );
}

/** Customers may only pay while the booking is live and not yet settled. */
export function canPay(input: { bookingStatus: BookingStatus; paymentStatus: PaymentStatus }): boolean {
  if (input.paymentStatus === "paid" || input.paymentStatus === "refunded") return false;
  if (input.paymentStatus === "partially_refunded") return false;
  return input.bookingStatus === "pending" || input.bookingStatus === "accepted";
}

export function canRefund(input: { paymentStatus: PaymentStatus; refundedAmount: number; total: number }): boolean {
  if (input.paymentStatus !== "paid" && input.paymentStatus !== "partially_refunded") return false;
  return input.refundedAmount < input.total;
}

/** Commission already recorded on the booking wins; otherwise the platform default applies. */
export function effectiveCommissionPercent(
  bookingPercent: number | null | undefined,
  platformPercent: number,
): number {
  return typeof bookingPercent === "number" && Number.isFinite(bookingPercent)
    ? bookingPercent
    : platformPercent;
}

export type BookingLike = {
  status: BookingStatus;
  payment_status: PaymentStatus;
  worker_payout: number;
  commission_amount: number;
  total_amount: number;
};

export type EarningsSummary = {
  gross: number;
  commission: number;
  released: number;
  pending: number;
  jobsCompleted: number;
};

export function summarizeEarnings(
  bookings: BookingLike[],
  releasedBookingIds: Set<string>,
  bookingIdOf: (booking: BookingLike, index: number) => string = (_b, i) => String(i),
): EarningsSummary {
  let gross = 0;
  let commission = 0;
  let released = 0;
  let pending = 0;
  let jobsCompleted = 0;

  bookings.forEach((booking, index) => {
    if (booking.payment_status !== "paid" && booking.payment_status !== "partially_refunded") return;
    if (booking.status === "completed") jobsCompleted += 1;
    gross += Number(booking.total_amount ?? 0);
    commission += Number(booking.commission_amount ?? 0);
    const payout = Number(booking.worker_payout ?? 0);
    if (releasedBookingIds.has(bookingIdOf(booking, index))) released += payout;
    else pending += payout;
  });

  return {
    gross: Math.round(gross * 100) / 100,
    commission: Math.round(commission * 100) / 100,
    released: Math.round(released * 100) / 100,
    pending: Math.round(pending * 100) / 100,
    jobsCompleted,
  };
}

export function statusTone(
  status: string,
): "neutral" | "info" | "success" | "warning" | "danger" {
  switch (status) {
    case "completed":
    case "paid":
    case "approved":
    case "released":
    case "processed":
      return "success";
    case "accepted":
    case "in_progress":
      return "info";
    case "pending":
    case "requested":
      return "warning";
    case "rejected":
    case "cancelled":
    case "failed":
    case "suspended":
      return "danger";
    case "refunded":
    case "partially_refunded":
      return "neutral";
    default:
      return "neutral";
  }
}
