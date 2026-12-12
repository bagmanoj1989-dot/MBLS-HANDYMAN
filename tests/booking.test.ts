import test from "node:test";
import assert from "node:assert/strict";

import {
  canPay,
  canRefund,
  canReview,
  canTransition,
  effectiveCommissionPercent,
  isActiveStatus,
  isTerminalStatus,
  payoutEligible,
  statusTone,
  summarizeEarnings,
  workerActions,
  type BookingLike,
} from "../lib/booking";

test("booking transitions follow the lifecycle", () => {
  assert.equal(canTransition("pending", "accepted"), true);
  assert.equal(canTransition("pending", "rejected"), true);
  assert.equal(canTransition("accepted", "in_progress"), true);
  assert.equal(canTransition("in_progress", "completed"), true);
  assert.equal(canTransition("pending", "completed"), false);
  assert.equal(canTransition("completed", "accepted"), false);
  assert.equal(canTransition("accepted", "accepted"), false);
});

test("terminal and active helpers agree with the transition table", () => {
  assert.equal(isTerminalStatus("completed"), true);
  assert.equal(isTerminalStatus("cancelled"), true);
  assert.equal(isTerminalStatus("pending"), false);
  assert.equal(isActiveStatus("in_progress"), true);
  assert.equal(isActiveStatus("rejected"), false);
  assert.deepEqual(workerActions("pending"), ["accepted", "rejected", "cancelled"]);
});

test("payout needs a completed, paid booking that is not already released", () => {
  assert.equal(payoutEligible({ bookingStatus: "completed", paymentStatus: "paid" }), true);
  assert.equal(
    payoutEligible({ bookingStatus: "completed", paymentStatus: "paid", payoutStatus: "released" }),
    false,
  );
  assert.equal(payoutEligible({ bookingStatus: "in_progress", paymentStatus: "paid" }), false);
  assert.equal(payoutEligible({ bookingStatus: "completed", paymentStatus: "unpaid" }), false);
});

test("customers can only pay live, unsettled bookings", () => {
  assert.equal(canPay({ bookingStatus: "pending", paymentStatus: "unpaid" }), true);
  assert.equal(canPay({ bookingStatus: "accepted", paymentStatus: "failed" }), true);
  assert.equal(canPay({ bookingStatus: "pending", paymentStatus: "paid" }), false);
  assert.equal(canPay({ bookingStatus: "completed", paymentStatus: "unpaid" }), false);
});

test("reviews are limited to completed, paid, unreviewed bookings", () => {
  assert.equal(canReview({ bookingStatus: "completed", paymentStatus: "paid", alreadyReviewed: false }), true);
  assert.equal(canReview({ bookingStatus: "completed", paymentStatus: "paid", alreadyReviewed: true }), false);
  assert.equal(canReview({ bookingStatus: "accepted", paymentStatus: "paid", alreadyReviewed: false }), false);
});

test("refunds stop once the paid amount is fully refunded", () => {
  assert.equal(canRefund({ paymentStatus: "paid", refundedAmount: 0, total: 500 }), true);
  assert.equal(canRefund({ paymentStatus: "partially_refunded", refundedAmount: 100, total: 500 }), true);
  assert.equal(canRefund({ paymentStatus: "paid", refundedAmount: 500, total: 500 }), false);
  assert.equal(canRefund({ paymentStatus: "unpaid", refundedAmount: 0, total: 500 }), false);
});

test("recorded booking commission wins over the platform default", () => {
  assert.equal(effectiveCommissionPercent(12, 15), 12);
  assert.equal(effectiveCommissionPercent(null, 15), 15);
  assert.equal(effectiveCommissionPercent(undefined, 15), 15);
});

test("earnings summary separates released and pending payouts", () => {
  const bookings: BookingLike[] = [
    { status: "completed", payment_status: "paid", total_amount: 1000, commission_amount: 150, worker_payout: 850 },
    { status: "completed", payment_status: "paid", total_amount: 500, commission_amount: 75, worker_payout: 425 },
    { status: "accepted", payment_status: "unpaid", total_amount: 300, commission_amount: 45, worker_payout: 255 },
  ];
  const summary = summarizeEarnings(bookings, new Set(["0"]));
  assert.deepEqual(summary, {
    gross: 1500,
    commission: 225,
    released: 850,
    pending: 425,
    jobsCompleted: 2,
  });
});

test("status tones map to badge colours", () => {
  assert.equal(statusTone("paid"), "success");
  assert.equal(statusTone("in_progress"), "info");
  assert.equal(statusTone("pending"), "warning");
  assert.equal(statusTone("cancelled"), "danger");
  assert.equal(statusTone("refunded"), "neutral");
  assert.equal(statusTone("something-else"), "neutral");
});
