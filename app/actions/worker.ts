"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/auth";
import { canTransition, payoutEligible, workerActions, type BookingStatus, type PaymentStatus } from "@/lib/booking";
import {
  bankAccountSchema,
  workerProfileSchema,
  workerServiceSchema,
  type ActionResult,
} from "@/lib/validation";
import { fieldErrors } from "@/lib/validation";
import { writeAudit } from "@/lib/audit";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";

async function t(key: string) {
  const locale = await getLocale();
  return translate(locale, key);
}

async function requireWorker() {
  const user = await getCurrentUser();
  if (!user || user.role !== "worker") return null;
  return user;
}

/** Create or update the signed-in worker's profile. Status is never self-assigned. */
export async function saveWorkerProfileAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await requireWorker();
  if (!user) return { ok: false, error: await t("error.forbidden") };

  const parsed = workerProfileSchema.safeParse({
    bio: formData.get("bio") ?? "",
    skills: formData.get("skills") ?? "",
    city: formData.get("city") ?? "",
    area: formData.get("area") ?? "",
    experienceYears: formData.get("experienceYears") ?? 0,
    hourlyRate: formData.get("hourlyRate") ?? 0,
    serviceRadiusKm: formData.get("serviceRadiusKm") ?? 10,
    nidNumber: formData.get("nidNumber") ?? "",
  });
  if (!parsed.success) {
    return { ok: false, error: await t("error.invalidInput"), errors: fieldErrors(parsed.error) };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const input = parsed.data;
  const skills = (input.skills ?? "")
    .split(",")
    .map((skill) => skill.trim())
    .filter(Boolean)
    .slice(0, 15);

  const payload = {
    id: user.id,
    bio_en: input.bio || null,
    skills,
    city: input.city || null,
    area: input.area || null,
    experience_years: input.experienceYears,
    hourly_rate: input.hourlyRate,
    service_radius_km: input.serviceRadiusKm,
    nid_number: input.nidNumber || null,
  };

  const { error } = await supabase.from("worker_profiles").upsert(payload, { onConflict: "id" });
  if (error) return { ok: false, error: error.message };

  const fullName = String(formData.get("fullName") ?? "").trim();
  if (fullName) {
    await supabase.from("profiles").update({ full_name: fullName }).eq("id", user.id);
  }

  await writeAudit({
    actorId: user.id,
    actorRole: "worker",
    action: "worker.profile_updated",
    entityType: "worker_profile",
    entityId: user.id,
  });

  revalidatePath("/dashboard/worker/profile");
  revalidatePath("/dashboard/worker");
  return { ok: true, message: await t("worker.profileSaved") };
}

/** Create or update one of the worker's priced services. */
export async function saveWorkerServiceAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await requireWorker();
  if (!user) return { ok: false, error: await t("error.forbidden") };

  const parsed = workerServiceSchema.safeParse({
    categoryId: formData.get("categoryId"),
    title: formData.get("title"),
    price: formData.get("price"),
    durationMinutes: formData.get("durationMinutes") ?? 60,
  });
  if (!parsed.success) {
    return { ok: false, error: await t("error.invalidInput"), errors: fieldErrors(parsed.error) };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const serviceId = String(formData.get("serviceId") ?? "");
  const payload = {
    worker_id: user.id,
    category_id: parsed.data.categoryId,
    title_en: parsed.data.title,
    title_bn: parsed.data.title,
    price: parsed.data.price,
    duration_minutes: parsed.data.durationMinutes,
    is_active: true,
  };

  if (serviceId) {
    const { error } = await supabase
      .from("worker_services")
      .update(payload)
      .eq("id", serviceId)
      .eq("worker_id", user.id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await supabase.from("worker_services").insert(payload);
    if (error) return { ok: false, error: error.message };
  }

  await writeAudit({
    actorId: user.id,
    actorRole: "worker",
    action: serviceId ? "worker.service_updated" : "worker.service_created",
    entityType: "worker_service",
    entityId: serviceId || null,
    metadata: { price: parsed.data.price, categoryId: parsed.data.categoryId },
  });

  revalidatePath("/dashboard/worker/services");
  return { ok: true, message: await t("worker.serviceSaved") };
}

export async function toggleWorkerServiceAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await requireWorker();
  if (!user) return { ok: false, error: await t("error.forbidden") };

  const serviceId = String(formData.get("serviceId") ?? "");
  const active = String(formData.get("isActive") ?? "") === "true";
  if (!serviceId) return { ok: false, error: await t("error.invalidInput") };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const { error } = await supabase
    .from("worker_services")
    .update({ is_active: !active })
    .eq("id", serviceId)
    .eq("worker_id", user.id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/dashboard/worker/services");
  return { ok: true, message: await t("worker.serviceSaved") };
}

/** Bank account details used for payouts. Only the last 4 digits are ever read back. */
export async function saveBankAccountAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await requireWorker();
  if (!user) return { ok: false, error: await t("error.forbidden") };

  const parsed = bankAccountSchema.safeParse({
    accountHolderName: formData.get("accountHolderName"),
    accountNumber: formData.get("accountNumber"),
    bankName: formData.get("bankName"),
    branchName: formData.get("branchName") ?? "",
    routingNumber: formData.get("routingNumber") ?? "",
    accountType: formData.get("accountType") ?? "savings",
  });
  if (!parsed.success) {
    return { ok: false, error: await t("error.invalidInput"), errors: fieldErrors(parsed.error) };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const input = parsed.data;
  const { error } = await supabase.from("bank_accounts").upsert(
    {
      worker_id: user.id,
      account_holder_name: input.accountHolderName,
      account_number: input.accountNumber,
      bank_name: input.bankName,
      branch_name: input.branchName || null,
      routing_number: input.routingNumber || null,
      account_type: input.accountType,
      is_verified: false,
      verified_at: null,
    },
    { onConflict: "worker_id" },
  );
  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: user.id,
    actorRole: "worker",
    action: "worker.bank_account_updated",
    entityType: "bank_account",
    entityId: user.id,
    metadata: { bank: input.bankName, last4: input.accountNumber.slice(-4) },
  });

  revalidatePath("/dashboard/worker/profile");
  return { ok: true, message: await t("worker.bankSaved") };
}

/** Worker accepts or rejects an assigned job. */
export async function respondToJobAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await requireWorker();
  if (!user) return { ok: false, error: await t("error.forbidden") };

  const bookingId = String(formData.get("bookingId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!bookingId || !["accept", "reject"].includes(decision)) {
    return { ok: false, error: await t("error.invalidInput") };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, worker_id, status")
    .eq("id", bookingId)
    .maybeSingle<{ id: string; worker_id: string; status: BookingStatus }>();

  if (!booking || booking.worker_id !== user.id) return { ok: false, error: await t("error.notFound") };

  const next: BookingStatus = decision === "accept" ? "accepted" : "rejected";
  if (!canTransition(booking.status, next)) return { ok: false, error: await t("error.invalidTransition") };

  const { error } = await supabase
    .from("bookings")
    .update({
      status: next,
      accepted_at: next === "accepted" ? new Date().toISOString() : null,
      cancellation_reason: next === "rejected" ? "Rejected by worker" : null,
    })
    .eq("id", booking.id)
    .eq("worker_id", user.id);
  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: user.id,
    actorRole: "worker",
    action: next === "accepted" ? "booking.accepted" : "booking.rejected",
    entityType: "booking",
    entityId: booking.id,
  });

  revalidatePath("/dashboard/worker/jobs");
  revalidatePath(`/dashboard/customer/bookings/${booking.id}`);
  return { ok: true, message: await t(next === "accepted" ? "worker.jobAccepted" : "worker.jobRejected") };
}

/** Worker moves a job to in-progress / completed. Completion can trigger the payout. */
export async function updateJobStatusAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await requireWorker();
  if (!user) return { ok: false, error: await t("error.forbidden") };

  const bookingId = String(formData.get("bookingId") ?? "");
  const next = String(formData.get("status") ?? "") as BookingStatus;
  if (!bookingId || !workerActions("pending").concat(["in_progress", "completed"]).includes(next)) {
    return { ok: false, error: await t("error.invalidInput") };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: await t("error.notConfigured") };

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, worker_id, status, payment_status")
    .eq("id", bookingId)
    .maybeSingle<{ id: string; worker_id: string; status: BookingStatus; payment_status: PaymentStatus }>();

  if (!booking || booking.worker_id !== user.id) return { ok: false, error: await t("error.notFound") };
  if (!canTransition(booking.status, next)) return { ok: false, error: await t("error.invalidTransition") };

  const { error } = await supabase
    .from("bookings")
    .update({
      status: next,
      completed_at: next === "completed" ? new Date().toISOString() : null,
    })
    .eq("id", booking.id)
    .eq("worker_id", user.id);
  if (error) return { ok: false, error: error.message };

  await writeAudit({
    actorId: user.id,
    actorRole: "worker",
    action: `booking.${next}`,
    entityType: "booking",
    entityId: booking.id,
  });

  // Immediate payout release once the job is complete and the payment is verified.
  let payoutMessage = "";
  if (next === "completed" && payoutEligible({ bookingStatus: "completed", paymentStatus: booking.payment_status })) {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { error: rpcError } = await admin.rpc("release_payout", {
        p_booking_id: booking.id,
        p_actor: null,
      });
      if (!rpcError) payoutMessage = ` ${await t("worker.payoutReleased")}`;
    }
  }

  revalidatePath("/dashboard/worker/jobs");
  revalidatePath("/dashboard/worker/earnings");
  revalidatePath(`/dashboard/customer/bookings/${booking.id}`);
  return { ok: true, message: `${await t("worker.statusUpdated")}${payoutMessage}` };
}
