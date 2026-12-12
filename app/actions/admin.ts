"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { payoutEligible, type BookingStatus, type PaymentStatus } from "@/lib/booking";
import { formatMoney } from "@/lib/money";
import {
  categorySchema,
  commissionSchema,
  refundSchema,
  type ActionResult,
} from "@/lib/validation";
import { fieldErrors } from "@/lib/validation";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";

async function t(key: string) {
  const locale = await getLocale();
  return translate(locale, key);
}

async function requireAdmin() {
  const user = await requireRole("admin");
  return user;
}

/* ------------------------------ worker approval --------------------------- */

export async function reviewWorkerAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const workerId = String(formData.get("workerId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!workerId || !["approve", "reject", "suspend", "reinstate"].includes(decision)) {
    return { ok: false, error: await t("error.invalidInput") };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const statusMap: Record<string, string> = {
    approve: "approved",
    reject: "rejected",
    suspend: "suspended",
    reinstate: "approved",
  };

  const { error } = await supabase
    .from("worker_profiles")
    .update({
      status: statusMap[decision],
      rejection_reason: decision === "reject" ? reason || null : null,
      approved_at: decision === "approve" || decision === "reinstate" ? new Date().toISOString() : null,
      approved_by: decision === "approve" || decision === "reinstate" ? admin.id : null,
    })
    .eq("id", workerId);
  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: admin.id,
    actorRole: "admin",
    action: `worker.${statusMap[decision]}`,
    entityType: "worker_profile",
    entityId: workerId,
    metadata: reason ? { reason } : null,
  });

  revalidatePath("/dashboard/admin/workers");
  revalidatePath("/workers");
  return { ok: true, message: await t("admin.workerUpdated") };
}

export async function verifyBankAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const workerId = String(formData.get("workerId") ?? "");
  const verify = String(formData.get("verify") ?? "true") === "true";
  if (!workerId) return { ok: false, error: await t("error.invalidInput") };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const { error } = await supabase
    .from("bank_accounts")
    .update({
      is_verified: verify,
      verified_at: verify ? new Date().toISOString() : null,
      verified_by: verify ? admin.id : null,
    })
    .eq("worker_id", workerId);
  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: admin.id,
    actorRole: "admin",
    action: verify ? "bank_account.verified" : "bank_account.unverified",
    entityType: "bank_account",
    entityId: workerId,
  });

  revalidatePath("/dashboard/admin/workers");
  return { ok: true, message: await t("admin.bankUpdated") };
}

/* -------------------------------- customers -------------------------------- */

export async function toggleCustomerBlockAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const customerId = String(formData.get("customerId") ?? "");
  const blocked = String(formData.get("isBlocked") ?? "") === "true";
  if (!customerId) return { ok: false, error: await t("error.invalidInput") };
  if (customerId === admin.id) return { ok: false, error: await t("error.forbidden") };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const { error } = await supabase.from("profiles").update({ is_blocked: !blocked }).eq("id", customerId);
  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: admin.id,
    actorRole: "admin",
    action: blocked ? "customer.unblocked" : "customer.blocked",
    entityType: "profile",
    entityId: customerId,
  });

  revalidatePath("/dashboard/admin/customers");
  return { ok: true, message: await t("admin.customerUpdated") };
}

/* -------------------------------- categories ------------------------------- */

export async function saveCategoryAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = categorySchema.safeParse({
    nameEn: formData.get("nameEn"),
    nameBn: formData.get("nameBn") ?? "",
    slug: formData.get("slug"),
    icon: formData.get("icon") ?? "",
    basePrice: formData.get("basePrice") ?? 0,
    sortOrder: formData.get("sortOrder") ?? 0,
    descriptionEn: formData.get("descriptionEn") ?? "",
    descriptionBn: formData.get("descriptionBn") ?? "",
  });
  if (!parsed.success) {
    return { ok: false, error: await t("error.invalidInput"), errors: fieldErrors(parsed.error) };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const categoryId = String(formData.get("categoryId") ?? "");
  const payload = {
    name_en: parsed.data.nameEn,
    name_bn: parsed.data.nameBn || parsed.data.nameEn,
    slug: parsed.data.slug,
    icon: parsed.data.icon || null,
    base_price: parsed.data.basePrice,
    sort_order: parsed.data.sortOrder,
    description_en: parsed.data.descriptionEn || null,
    description_bn: parsed.data.descriptionBn || null,
    is_active: String(formData.get("isActive") ?? "true") === "true",
  };

  const { error } = categoryId
    ? await supabase.from("service_categories").update(payload).eq("id", categoryId)
    : await supabase.from("service_categories").insert(payload);
  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: admin.id,
    actorRole: "admin",
    action: categoryId ? "category.updated" : "category.created",
    entityType: "service_category",
    entityId: categoryId || null,
    metadata: { slug: payload.slug },
  });

  revalidatePath("/dashboard/admin/categories");
  revalidatePath("/services");
  return { ok: true, message: await t("admin.categorySaved") };
}

/* -------------------------------- commission ------------------------------- */

export async function setCommissionAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = commissionSchema.safeParse({ percent: formData.get("percent") });
  if (!parsed.success) {
    return { ok: false, error: await t("error.invalidInput"), errors: fieldErrors(parsed.error) };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const { error } = await supabase.from("platform_settings").upsert(
    {
      key: "commission_percent",
      value: parsed.data.percent,
      updated_by: admin.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" },
  );
  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: admin.id,
    actorRole: "admin",
    action: "settings.commission_updated",
    entityType: "platform_settings",
    entityId: "commission_percent",
    metadata: { percent: parsed.data.percent },
  });

  revalidatePath("/dashboard/admin/settings");
  revalidatePath("/dashboard/admin");
  return { ok: true, message: await t("admin.commissionSaved") };
}

/* --------------------------------- bookings -------------------------------- */

export async function adminCancelBookingAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const bookingId = String(formData.get("bookingId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim() || "Cancelled by MBLS admin";
  if (!bookingId) return { ok: false, error: await t("error.invalidInput") };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, status, payment_status")
    .eq("id", bookingId)
    .maybeSingle<{ id: string; status: BookingStatus; payment_status: PaymentStatus }>();
  if (!booking) return { ok: false, error: await t("error.notFound") };
  if (booking.payment_status === "paid") {
    return { ok: false, error: await t("admin.refundFirst") };
  }
  if (["completed", "cancelled"].includes(booking.status)) {
    return { ok: false, error: await t("error.invalidTransition") };
  }

  const { error } = await supabase
    .from("bookings")
    .update({ status: "cancelled", cancellation_reason: reason, cancelled_at: new Date().toISOString() })
    .eq("id", bookingId);
  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: admin.id,
    actorRole: "admin",
    action: "booking.cancelled_by_admin",
    entityType: "booking",
    entityId: bookingId,
    metadata: { reason },
  });

  revalidatePath("/dashboard/admin/bookings");
  return { ok: true, message: await t("admin.bookingCancelled") };
}

/* --------------------------------- refunds --------------------------------- */

export async function reviewRefundAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const refundId = String(formData.get("refundId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!refundId || !["approve", "reject", "process"].includes(decision)) {
    return { ok: false, error: await t("error.invalidInput") };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const { data: refund } = await supabase
    .from("refunds")
    .select("id, booking_id, amount, status")
    .eq("id", refundId)
    .maybeSingle<{ id: string; booking_id: string; amount: number; status: string }>();
  if (!refund) return { ok: false, error: await t("error.notFound") };

  const statusMap: Record<string, string> = { approve: "approved", reject: "rejected", process: "processed" };

  const { error } = await supabase
    .from("refunds")
    .update({
      status: statusMap[decision],
      reviewed_by: admin.id,
      reviewed_at: new Date().toISOString(),
      processed_at: decision === "process" ? new Date().toISOString() : null,
    })
    .eq("id", refundId);
  if (error) return { ok: false, error: error.message };

  if (decision === "process") {
    const { data: booking } = await supabase
      .from("bookings")
      .select("id, total_amount, refunded_amount")
      .eq("id", refund.booking_id)
      .maybeSingle<{ id: string; total_amount: number; refunded_amount: number }>();
    if (booking) {
      const refunded = Number(booking.refunded_amount ?? 0) + Number(refund.amount);
      const fullyRefunded = refunded >= Number(booking.total_amount) - 0.01;
      await supabase
        .from("bookings")
        .update({
          refunded_amount: refunded,
          payment_status: fullyRefunded ? "refunded" : "partially_refunded",
          status: fullyRefunded ? "cancelled" : undefined,
        })
        .eq("id", booking.id);
    }
  }

  await writeAudit({
    actorId: admin.id,
    actorRole: "admin",
    action: `refund.${statusMap[decision]}`,
    entityType: "refund",
    entityId: refundId,
    metadata: { amount: refund.amount, bookingId: refund.booking_id },
  });

  revalidatePath("/dashboard/admin/refunds");
  revalidatePath("/dashboard/admin/payments");
  return { ok: true, message: await t("admin.refundUpdated") };
}

export async function createRefundAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = refundSchema.safeParse({
    bookingId: formData.get("bookingId"),
    amount: formData.get("amount"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { ok: false, error: await t("error.invalidInput"), errors: fieldErrors(parsed.error) };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, customer_id, total_amount, refunded_amount, payment_status")
    .eq("id", parsed.data.bookingId)
    .maybeSingle<{
      id: string;
      customer_id: string;
      total_amount: number;
      refunded_amount: number;
      payment_status: PaymentStatus;
    }>();
  if (!booking) return { ok: false, error: await t("error.notFound") };
  if (booking.payment_status !== "paid" && booking.payment_status !== "partially_refunded") {
    return { ok: false, error: await t("admin.noPaidPayment") };
  }
  const remaining = Number(booking.total_amount) - Number(booking.refunded_amount ?? 0);
  if (parsed.data.amount > remaining + 0.01) {
    return { ok: false, error: `${await t("admin.refundTooLarge")} (${formatMoney(remaining)})` };
  }

  const { error } = await supabase.from("refunds").insert({
    booking_id: booking.id,
    customer_id: booking.customer_id,
    amount: parsed.data.amount,
    reason: parsed.data.reason,
    status: "approved",
    reviewed_by: admin.id,
    reviewed_at: new Date().toISOString(),
  });
  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: admin.id,
    actorRole: "admin",
    action: "refund.created",
    entityType: "refund",
    entityId: booking.id,
    metadata: { amount: parsed.data.amount },
  });

  revalidatePath("/dashboard/admin/refunds");
  return { ok: true, message: await t("admin.refundCreated") };
}

/* --------------------------------- payouts --------------------------------- */

export async function releasePayoutAdminAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const bookingId = String(formData.get("bookingId") ?? "");
  if (!bookingId) return { ok: false, error: await t("error.invalidInput") };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, status, payment_status")
    .eq("id", bookingId)
    .maybeSingle<{ id: string; status: BookingStatus; payment_status: PaymentStatus }>();
  if (!booking) return { ok: false, error: await t("error.notFound") };
  if (!payoutEligible({ bookingStatus: booking.status, paymentStatus: booking.payment_status })) {
    return { ok: false, error: await t("admin.payoutNotEligible") };
  }

  const adminClient = createSupabaseAdminClient();
  if (!adminClient) return { ok: false, error: await t("error.notConfigured") };

  const { error } = await adminClient.rpc("release_payout", { p_booking_id: bookingId, p_actor: admin.id });
  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: admin.id,
    actorRole: "admin",
    action: "payout.released",
    entityType: "booking",
    entityId: bookingId,
  });

  revalidatePath("/dashboard/admin/payments");
  revalidatePath("/dashboard/worker/earnings");
  return { ok: true, message: await t("admin.payoutReleased") };
}

export async function markPayoutPaidAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const payoutId = String(formData.get("payoutId") ?? "");
  if (!payoutId) return { ok: false, error: await t("error.invalidInput") };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const { error } = await supabase
    .from("payouts")
    .update({ status: "paid", paid_at: new Date().toISOString() })
    .eq("id", payoutId);
  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: admin.id,
    actorRole: "admin",
    action: "payout.marked_paid",
    entityType: "payout",
    entityId: payoutId,
  });

  revalidatePath("/dashboard/admin/payments");
  return { ok: true, message: await t("admin.payoutMarkedPaid") };
}
