"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { resolveAppUrl } from "@/lib/config/app-url";
import { dashboardPathFor } from "@/lib/auth";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionary";
import {
  emailSchema,
  otpSchema,
  passwordSchema,
  phoneSchema,
  type ActionResult,
} from "@/lib/validation";
import type { UserRole } from "@/lib/types";

const DEFAULT_NEXT = "/dashboard";

/** Locale-aware translator for user facing action messages. */
async function translator() {
  const locale = await getLocale();
  return (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars);
}

function safeNext(value: FormDataEntryValue | null): string | null {
  const raw = typeof value === "string" ? value : "";
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  return raw;
}

async function destinationAfterAuth(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  requestedNext: string | null,
): Promise<string> {
  if (!supabase) return DEFAULT_NEXT;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "/login";
  if (requestedNext && requestedNext !== DEFAULT_NEXT) return requestedNext;

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const role = ((profile as { role?: UserRole } | null)?.role ?? "customer") as UserRole;
  return dashboardPathFor(role);
}

export async function signInEmailAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const t = await translator();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: t("setup.notReady") };

  const emailResult = emailSchema.safeParse(String(formData.get("email") ?? ""));
  const passwordResult = passwordSchema.safeParse(String(formData.get("password") ?? ""));
  if (!emailResult.success) return { ok: false, error: emailResult.error.issues[0]?.message ?? t("errors.validation") };
  if (!passwordResult.success) return { ok: false, error: passwordResult.error.issues[0]?.message ?? t("errors.validation") };

  const { error } = await supabase.auth.signInWithPassword({
    email: emailResult.data,
    password: passwordResult.data,
  });
  if (error) return { ok: false, error: error.message };

  const next = safeNext(formData.get("next"));
  redirect(await destinationAfterAuth(supabase, next));
}

export async function signUpEmailAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const t = await translator();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: t("setup.notReady") };

  const emailResult = emailSchema.safeParse(String(formData.get("email") ?? ""));
  const passwordResult = passwordSchema.safeParse(String(formData.get("password") ?? ""));
  const fullName = String(formData.get("fullName") ?? "").trim();
  const role = String(formData.get("role") ?? "customer") === "worker" ? "worker" : "customer";

  if (!emailResult.success) return { ok: false, error: emailResult.error.issues[0]?.message ?? t("errors.validation") };
  if (!passwordResult.success) return { ok: false, error: passwordResult.error.issues[0]?.message ?? t("errors.validation") };
  if (fullName.length < 2) return { ok: false, error: t("auth.fullName") };

  // Absolute redirect target: configured URL, else this deployment's public host.
  const baseUrl = await resolveAppUrl();
  const { data, error } = await supabase.auth.signUp({
    email: emailResult.data,
    password: passwordResult.data,
    options: {
      data: { full_name: fullName, role },
      emailRedirectTo: `${baseUrl}/auth/callback?next=${encodeURIComponent(DEFAULT_NEXT)}`,
    },
  });
  if (error) return { ok: false, error: error.message };

  if (data.session) {
    redirect(await destinationAfterAuth(supabase, safeNext(formData.get("next"))));
  }

  return { ok: true, message: t("auth.emailVerifyNote") };
}

export async function sendOtpAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const t = await translator();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: t("setup.notReady") };

  const phoneResult = phoneSchema.safeParse(String(formData.get("phone") ?? ""));
  if (!phoneResult.success) {
    return { ok: false, error: phoneResult.error.issues[0]?.message ?? t("errors.validation") };
  }

  const fullName = String(formData.get("fullName") ?? "").trim();
  const role = String(formData.get("role") ?? "customer") === "worker" ? "worker" : "customer";

  const { error } = await supabase.auth.signInWithOtp({
    phone: phoneResult.data,
    options: {
      shouldCreateUser: true,
      data: { full_name: fullName || undefined, role },
    },
  });
  if (error) return { ok: false, error: error.message };

  return {
    ok: true,
    message: t("auth.otpSent", { phone: phoneResult.data }),
    data: { phone: phoneResult.data },
  };
}

export async function verifyOtpAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const t = await translator();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: t("setup.notReady") };

  const phoneResult = phoneSchema.safeParse(String(formData.get("phone") ?? ""));
  const otpResult = otpSchema.safeParse(String(formData.get("token") ?? ""));
  if (!phoneResult.success) return { ok: false, error: t("errors.validation") };
  if (!otpResult.success) {
    return { ok: false, error: otpResult.error.issues[0]?.message ?? t("errors.validation") };
  }

  const { error } = await supabase.auth.verifyOtp({
    phone: phoneResult.data,
    token: otpResult.data,
    type: "sms",
  });
  if (error) return { ok: false, error: error.message };

  redirect(await destinationAfterAuth(supabase, safeNext(formData.get("next"))));
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase?.auth.signOut();
  redirect("/");
}
