import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_COMMISSION_PERCENT,
  amountsMatch,
  clampCommissionPercent,
  computeCommission,
  formatMoney,
  formatMoneyCompact,
  fromPoisha,
  roundMoney,
  sumMoney,
  toPoisha,
} from "../lib/money";

test("roundMoney keeps two decimals", () => {
  assert.equal(roundMoney(10.005), 10.01);
  assert.equal(roundMoney(10.004), 10);
  assert.equal(roundMoney(Number.NaN), 0);
});

test("minor unit conversion round trips (paise)", () => {
  assert.equal(toPoisha(12.34), 1234);
  assert.equal(fromPoisha(1234), 12.34);
  // Razorpay expects the smallest INR unit: 1 rupee = 100 paise.
  assert.equal(toPoisha(499), 49900);
  assert.equal(fromPoisha(49900), 499);
});

test("commission splits the service price", () => {
  const split = computeCommission(1000, 15);
  assert.equal(split.amount, 1000);
  assert.equal(split.commissionAmount, 150);
  assert.equal(split.workerPayout, 850);
  assert.equal(split.commissionPercent, 15);
  // aliases mirror the canonical fields
  assert.equal(split.total, split.amount);
  assert.equal(split.commission, split.commissionAmount);
  assert.equal(split.payout, split.workerPayout);
  // the split must never create or destroy money
  assert.equal(roundMoney(split.commissionAmount + split.workerPayout), split.amount);
});

test("commission rounding is poisha exact", () => {
  const split = computeCommission(999.99, 15);
  assert.equal(split.commissionAmount, 150);
  assert.equal(split.workerPayout, 849.99);
  assert.equal(roundMoney(split.commissionAmount + split.workerPayout), 999.99);
});

test("commission percent is clamped to the platform range", () => {
  assert.equal(clampCommissionPercent(80), 50);
  assert.equal(clampCommissionPercent(-5), 0);
  assert.equal(clampCommissionPercent(Number.NaN), DEFAULT_COMMISSION_PERCENT);
  assert.equal(computeCommission(100, 80).commissionAmount, 50);
  assert.equal(computeCommission(100, -5).commissionAmount, 0);
});

test("zero and negative amounts are safe", () => {
  assert.deepEqual(
    [computeCommission(0, 15).commissionAmount, computeCommission(0, 15).workerPayout],
    [0, 0],
  );
  assert.equal(computeCommission(-250, 15).amount, 0);
});

test("amountsMatch tolerates a one poisha gateway difference", () => {
  assert.equal(amountsMatch(1000, 1000), true);
  assert.equal(amountsMatch(1000, 1000.01), true);
  assert.equal(amountsMatch(1000, 1000.02), false);
});

test("money formatting works in both languages", () => {
  assert.equal(formatMoney(1234.5, "en"), "₹1,234.50");
  assert.equal(formatMoney(1234.5, "bn"), "₹১,২৩৪.৫০");
  assert.equal(formatMoneyCompact(12500, "en"), "₹12.5K");
});

test("sumMoney avoids float drift", () => {
  assert.equal(sumMoney([0.1, 0.2]), 0.3);
  assert.equal(sumMoney([]), 0);
});
