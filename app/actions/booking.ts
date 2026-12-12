"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/auth";
import { getCommissionPercent } from "@/lib/queries";
import { computeCommission } from "@/lib/money";
import { canTransition, type BookingStatus } from "@/lib/booking";
import { bookingSchema, reviewSchema, cancelSchema, type ActionResult } from "@/lib/validation";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import { writeAudit } from "@/lib/audit";
import { dashboardPathFor } from "@/lib/auth";

async function t(key: string) {
  const locale = await getLocale();
  return translate(locale, key);
}

function fieldErrors(error: { issues: { path: (string | number | symbol)[]; message: string }[] }) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
}

/** Creates a booking for the signed-in customer. */
export async function createBookingAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: await t("error.signInRequired") };

  const parsed = bookingSchema.safeParse({
    workerId: formData.get("workerId"),
    workerServiceId: formData.get("workerServiceId"),
    scheduledDate: formData.get("scheduledDate"),
    scheduledSlot: formData.get("scheduledSlot"),
    address: formData.get("address"),
    notes: formData.get("notes") ?? "",
  });

  if (!parsed.success) {
    return { ok: false, error: await t("error.invalidInput"), errors: fieldErrors(parsed.error) };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const input = parsed.data;

  const { data: worker } = await supabase
    .from("worker_profiles")
    .select("id, status")
    .eq("id", input.workerId)
    .maybeSingle<{ id: string; status: string }>();

  if (!worker || worker.status !== "approved") {
    return { ok: false, error: await t("error.workerUnavailable") };
  }

  const { data: service } = await supabase
    .from("worker_services")
    .select("id, worker_id, category_id, price, is_active")
    .eq("id", input.workerServiceId)
    .maybeSingle<{ id: string; worker_id: string; category_id: string; price: number; is_active: boolean }>();

  if (!service || !service.is_active || service.worker_id !== worker.id) {
    return { ok: false, error: await t("error.serviceUnavailable") };
  }

  const price = Number(service.price);
  const percent = await getCommissionPercent();
  const split = computeCommission(price, percent);

  const { data: inserted, error } = await supabase
    .from("bookings")
    .insert({
      customer_id: user.id,
      worker_id: worker.id,
      category_id: service.category_id,
      worker_service_id: service.id,
      scheduled_date: input.scheduledDate,
      scheduled_slot: input.scheduledSlot,
      address: input.address,
      notes: input.notes || null,
      service_price: split.amount,
      total_amount: split.amount,
      commission_percent: split.commissionPercent,
      commission_amount: split.commissionAmount,
      worker_payout: split.workerPayout,
      status: "pending",
      payment_status: "unpaid",
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !inserted) {
    return { ok: false, error: error?.message ?? (await t("error.generic")) };
  }

  await writeAudit({
    actorId: user.id,
    actorRole: user.role,
    action: "booking.created",
    entityType: "booking",
    entityId: inserted.id,
    metadata: { workerId: worker.id, amount: split.amount },
  });

  revalidatePath("/dashboard/customer");
  redirect(`/dashboard/customer/bookings/${inserted.id}`);
}

/** Customer cancels their own booking (before completion). */
export async function cancelBookingAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: await t("error.signInRequired") };

  const parsed = cancelSchema.safeParse({
    bookingId: formData.get("bookingId"),
    reason: formData.get("reason") ?? "",
  });
  if (!parsed.success) {
    return { ok: false, error: await t("error.invalidInput"), errors: fieldErrors(parsed.error) };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, customer_id, status, payment_status")
    .eq("id", parsed.data.bookingId)
    .maybeSingle<{ id: string; customer_id: string; status: BookingStatus; payment_status: string }>();

  if (!booking || booking.customer_id !== user.id) {
    return { ok: false, error: await t("error.notFound") };
  }
  if (booking.payment_status === "paid") {
    return { ok: false, error: await t("customer.paidCancelNote") };
  }
  if (!canTransition(booking.status, "cancelled")) {
    return { ok: false, error: await t("error.invalidTransition") };
  }

  const { error } = await supabase
    .from("bookings")
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
      cancellation_reason: parsed.data.reason || "Cancelled by customer",
    })
    .eq("id", booking.id)
    .eq("customer_id", user.id);

  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: user.id,
    actorRole: user.role,
    action: "booking.cancelled",
    entityType: "booking",
    entityId: booking.id,
    metadata: { reason: parsed.data.reason },
  });

  revalidatePath(`/dashboard/customer/bookings/${booking.id}`);
  revalidatePath("/dashboard/customer");
  return { ok: true, message: await t("customer.bookingCancelled") };
}

/** Customer reviews a completed, paid booking. */
export async function submitReviewAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: await t("error.signInRequired") };

  const parsed = reviewSchema.safeParse({
    bookingId: formData.get("bookingId"),
    rating: formData.get("rating"),
    comment: formData.get("comment") ?? "",
  });
  if (!parsed.success) {
    return { ok: false, error: await t("error.invalidInput"), errors: fieldErrors(parsed.error) };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, customer_id, worker_id, status, payment_status")
    .eq("id", parsed.data.bookingId)
    .maybeSingle<{
      id: string;
      customer_id: string;
      worker_id: string;
      status: BookingStatus;
      payment_status: string;
    }>();

  if (!booking || booking.customer_id !== user.id) {
    return { ok: false, error: await t("error.notFound") };
  }
  if (booking.status !== "completed" || booking.payment_status !== "paid") {
    return { ok: false, error: await t("customer.onlyCompleted") };
  }

  const { data: existing } = await supabase
    .from("reviews")
    .select("id")
    .eq("booking_id", booking.id)
    .maybeSingle<{ id: string }>();
  if (existing) return { ok: false, error: await t("customer.reviewExists") };

  const { error } = await supabase.from("reviews").insert({
    booking_id: booking.id,
    customer_id: user.id,
    worker_id: booking.worker_id,
    rating: parsed.data.rating,
    comment: parsed.data.comment || null,
  });

  if (error) return { ok: false, error: error.message };

  // Recalculate the worker's aggregate rating with the privileged client.
  const admin = createSupabaseAdminClient();
  if (admin) {
    const { data: all } = await admin.from("reviews").select("rating").eq("worker_id", booking.worker_id);
    const ratings = (all ?? []).map((row) => Number((row as { rating: number }).rating)).filter((n) => n > 0);
    if (ratings.length) {
      const avg = Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 100) / 100;
      await admin
        .from("worker_profiles")
        .update({ rating_avg: avg, rating_count: ratings.length })
        .eq("id", booking.worker_id);
    }
  }

  await writeAudit({
    actorId: user.id,
    actorRole: user.role,
    action: "review.created",
    entityType: "booking",
    entityId: booking.id,
    metadata: { rating: parsed.data.rating },
  });

  revalidatePath(`/dashboard/customer/bookings/${booking.id}`);
  revalidatePath(`/workers/${booking.worker_id}`);
  return { ok: true, message: await t("customer.reviewThanks") };
}

/** Redirect helper used by the pay button when no gateway is configured. */
export async function goToDashboardAction() {
  const user = await getCurrentUser();
  redirect(user ? dashboardPathFor(user.role) : "/login");
}
