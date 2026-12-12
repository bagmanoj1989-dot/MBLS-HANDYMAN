import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  bookingSchema,
  cancelSchema,
  commissionSchema,
  fieldErrors,
  payoutReleaseSchema,
  phoneSchema,
  refundSchema,
} from "../lib/validation";

const validBooking = {
  workerId: randomUUID(),
  workerServiceId: randomUUID(),
  scheduledDate: "2030-01-15",
  scheduledSlot: "10:30",
  address: "House 12, Road 4, Dhanmondi, Dhaka",
  notes: "",
};

test("a complete booking payload validates", () => {
  const result = bookingSchema.safeParse(validBooking);
  assert.equal(result.success, true);
});

test("booking validation rejects a missing worker and a short address", () => {
  const missingWorker = bookingSchema.safeParse({ ...validBooking, workerId: undefined });
  assert.equal(missingWorker.success, false);

  const shortAddress = bookingSchema.safeParse({ ...validBooking, address: "Dhaka" });
  assert.equal(shortAddress.success, false);
  if (!shortAddress.success) {
    assert.match(fieldErrors(shortAddress.error).address, /complete address/i);
  }
});

test("phone numbers must be E.164", () => {
  assert.equal(phoneSchema.safeParse("+8801712345678").success, true);
  assert.equal(phoneSchema.safeParse("01712345678").success, false);
});

test("commission must stay inside the platform range", () => {
  assert.equal(commissionSchema.safeParse({ percent: "15" }).success, true);
  assert.equal(commissionSchema.safeParse({ percent: 60 }).success, false);
  assert.equal(commissionSchema.safeParse({ percent: -1 }).success, false);
});

test("payout release and cancel actions require a booking id", () => {
  const id = randomUUID();
  assert.equal(payoutReleaseSchema.safeParse({ bookingId: id }).success, true);
  assert.equal(payoutReleaseSchema.safeParse({ bookingId: "not-a-uuid" }).success, false);
  assert.equal(cancelSchema.safeParse({ bookingId: id }).success, true);
  assert.equal(cancelSchema.safeParse({ bookingId: id, reason: "Plans changed" }).success, true);
});

test("refunds require a positive amount and a reason", () => {
  const base = { bookingId: randomUUID(), amount: 100, reason: "Worker did not arrive" };
  assert.equal(refundSchema.safeParse(base).success, true);
  assert.equal(refundSchema.safeParse({ ...base, amount: 0 }).success, false);
  assert.equal(refundSchema.safeParse({ ...base, reason: "no" }).success, false);
});
