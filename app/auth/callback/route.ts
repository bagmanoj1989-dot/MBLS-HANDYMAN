import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { dashboardPathFor } from "@/lib/auth";

/** Handles the email-confirmation / magic-link redirect from Supabase Auth. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const rawNext = url.searchParams.get("next") ?? "/dashboard";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/dashboard";

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=missing_code", url.origin));
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(new URL("/setup", url.origin));
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL("/login?error=invalid_link", url.origin));
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user && next === "/dashboard") {
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    const role = ((profile as { role?: "customer" | "worker" | "admin" } | null)?.role ?? "customer") as
      | "customer"
      | "worker"
      | "admin";
    return NextResponse.redirect(new URL(dashboardPathFor(role), url.origin));
  }

  return NextResponse.redirect(new URL(next, url.origin));
}
