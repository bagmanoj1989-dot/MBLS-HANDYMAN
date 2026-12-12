"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/auth";
import { getCommissionPercent } from "@/lib/queries";
import { computeCommission, roundMoney } from "@/lib/money";
import { canPay, payoutEligible, type BookingStatus, type PaymentStatus } from "@/lib/booking";
import { payoutReleaseSchema, refundSchema, type ActionResult } from "@/lib/validation";
import { writeAudit } from "@/lib/audit";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import { createHmac, timingSafeEqual } from "node:crypto";

async function t(key: string) {
  const locale = await getLocale();
  return translate(locale, key);
}

/**
 * Single source of truth for "a payment was verified by the provider".
 * Idempotent: a repeated webhook for the same transaction cannot double-credit.
 * Called only from server-side routes (webhook/IPN) with a provider-verified payload.
 */
export async function recordVerifiedPayment(input: {
  bookingId: string;
  provider: string;
  transactionId: string;
  amount: number;
  currency: string;
  method?: string | null;
  providerRef?: string | null;
  raw?: unknown;
}): Promise<{ ok: boolean; error?: string; alreadyRecorded?: boolean; payoutReleased?: boolean }> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { ok: false, error: "service_role_not_configured" };

  const { data: booking } = await admin
    .from("bookings")
    .select("id, status, payment_status, total_amount, worker_id, commission_percent, commission_amount, worker_payout")
    .eq("id", input.bookingId)
    .maybeSingle<{
      id: string;
      status: BookingStatus;
      payment_status: PaymentStatus;
      total_amount: number;
      worker_id: string;
      commission_percent: number;
      commission_amount: number;
      worker_payout: number;
    }>();

  if (!booking) return { ok: false, error: "booking_not_found" };

  const { data: existing } = await admin
    .from("payments")
    .select("id, status")
    .eq("provider", input.provider)
    .eq("transaction_id", input.transactionId)
    .maybeSingle<{ id: string; status: string }>();

  if (existing && existing.status === "paid") {
    return { ok: true, alreadyRecorded: true };
  }

  // Recompute the split from the platform commission to keep ledger integrity,
  // while never letting the split exceed the amount actually collected.
  const platformPercent = await getCommissionPercent();
  const percent = Number.isFinite(booking.commission_percent) ? booking.commission_percent : platformPercent;
  const split = computeCommission(roundMoney(input.amount), percent);

  const paymentRow = {
    booking_id: booking.id,
    provider: input.provider,
    provider_ref: input.providerRef ?? null,
    transaction_id: input.transactionId,
    amount: roundMoney(input.amount),
    currency: input.currency || "BDT",
    status: "paid" as PaymentStatus,
    method: input.method ?? null,
    verified_at: new Date().toISOString(),
    raw_payload: (input.raw ?? null) as unknown,
  };

  if (existing) {
    const { error } = await admin.from("payments").update(paymentRow).eq("id", existing.id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await admin.from("payments").insert(paymentRow);
    if (error) return { ok: false, error: error.message };
  }

  const { error: bookingError } = await admin
    .from("bookings")
    .update({
      payment_status: "paid",
      commission_percent: split.commissionPercent,
      commission_amount: split.commissionAmount,
      worker_payout: split.workerPayout,
    })
    .eq("id", booking.id);

  if (bookingError) return { ok: false, error: bookingError.message };

  await writeAudit({
    actorId: null,
    actorRole: "system",
    action: "payment.verified",
    entityType: "booking",
    entityId: booking.id,
    metadata: {
      provider: input.provider,
      transactionId: input.transactionId,
      amount: roundMoney(input.amount),
      commission: split.commissionAmount,
      workerPayout: split.workerPayout,
    },
  });

  // Immediate payout release once the job is complete and the provider verified payment.
  let payoutReleased = false;
  const { data: fresh } = await admin
    .from("bookings")
    .select("id, status, payment_status")
    .eq("id", booking.id)
    .maybeSingle<{ id: string; status: BookingStatus; payment_status: PaymentStatus }>();

  if (fresh && payoutEligible({ bookingStatus: fresh.status, paymentStatus: fresh.payment_status })) {
    const { error: rpcError } = await admin.rpc("release_payout", {
      p_booking_id: booking.id,
      p_actor: null,
    });
    payoutReleased = !rpcError;
  }

  return { ok: true, payoutReleased };
}

/**
 * Customer-initiated refund request. Money is never moved here: an admin must
 * approve and process it through the gateway dashboard / payout reversal.
 */
export async function requestRefundAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: await t("error.signInRequired") };

  const parsed = refundSchema.safeParse({
    bookingId: formData.get("bookingId"),
    amount: formData.get("amount"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? (await t("error.invalidInput")) };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return { ok: false, error: await t("error.notConfigured") };

  const { data: booking } = await admin
    .from("bookings")
    .select("id, customer_id, payment_status, total_amount")
    .eq("id", parsed.data.bookingId)
    .maybeSingle<{ id: string; customer_id: string; payment_status: PaymentStatus; total_amount: number }>();

  if (!booking || booking.customer_id !== user.id) return { ok: false, error: await t("error.notFound") };
  if (booking.payment_status !== "paid") return { ok: false, error: await t("admin.refundNeedsPaid") };
  if (parsed.data.amount > Number(booking.total_amount)) {
    return { ok: false, error: await t("error.refundTooLarge") };
  }

  const { data: payment } = await admin
    .from("payments")
    .select("id")
    .eq("booking_id", booking.id)
    .eq("status", "paid")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<{ id: string }>();

  if (!payment) return { ok: false, error: await t("error.noPayment") };

  const { error } = await admin.from("refunds").insert({
    booking_id: booking.id,
    payment_id: payment.id,
    amount: roundMoney(parsed.data.amount),
    reason: parsed.data.reason,
    status: "requested",
    requested_by: user.id,
  });

  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: user.id,
    actorRole: user.role,
    action: "refund.requested",
    entityType: "booking",
    entityId: booking.id,
    metadata: { amount: roundMoney(parsed.data.amount) },
  });

  revalidatePath(`/dashboard/customer/bookings/${booking.id}`);
  return { ok: true, message: await t("admin.refundCreated") };
}

/** Admin: manually release a worker payout for a completed, paid booking. */
export async function releasePayoutAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return { ok: false, error: await t("error.forbidden") };

  const parsed = payoutReleaseSchema.safeParse({ bookingId: formData.get("bookingId") });
  if (!parsed.success) return { ok: false, error: await t("error.invalidInput") };

  const admin = createSupabaseAdminClient();
  if (!admin) return { ok: false, error: await t("error.notConfigured") };

  const { error } = await admin.rpc("release_payout", {
    p_booking_id: parsed.data.bookingId,
    p_actor: user.id,
  });

  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: user.id,
    actorRole: user.role,
    action: "payout.released",
    entityType: "booking",
    entityId: parsed.data.bookingId,
  });

  revalidatePath("/dashboard/admin/payments");
  revalidatePath("/dashboard/admin");
  return { ok: true, message: await t("admin.payoutReleased") };
}

/** Verifies an HMAC signature produced by the payment provider (webhook/IPN). */
export function verifyWebhookSignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature.trim().toLowerCase(), "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
