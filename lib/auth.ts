import "server-only";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "./supabase/server";
import type { Profile, SessionUser, UserRole } from "./types";

export async function getCurrentUser(): Promise<SessionUser | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, full_name, phone, email, preferred_language, is_blocked")
    .eq("id", user.id)
    .maybeSingle<Profile>();

  if (!profile) {
    // Session exists but the profile trigger has not run (or was deleted): fall back
    // to the safest role so the user cannot escalate privileges.
    return {
      id: user.id,
      role: "customer",
      fullName: user.phone ?? user.email ?? "MBLS user",
      phone: user.phone ?? null,
      email: user.email ?? null,
      locale: "en",
      profile: {
        full_name: user.user_metadata?.full_name ?? null,
        phone: user.phone ?? null,
        city: null,
      },
    };
  }

  return {
    id: profile.id,
    role: (profile.role ?? "customer") as UserRole,
    fullName: profile.full_name?.trim() || profile.phone || profile.email || "MBLS user",
    phone: profile.phone,
    email: profile.email,
    locale: profile.preferred_language === "bn" ? "bn" : "en",
    profile: {
      full_name: profile.full_name ?? null,
      phone: profile.phone ?? null,
      // City is collected on the worker profile; customers fall back to the default.
      city: null,
    },
  };
}

/** Redirects unauthenticated visitors to the login page. */
export async function requireUser(nextPath = "/dashboard"): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return user;
}

/** Redirects users that do not hold the required role. */
export async function requireRole(role: UserRole, nextPath = "/dashboard"): Promise<SessionUser> {
  const user = await requireUser(nextPath);
  if (user.role !== role) redirect("/dashboard?denied=1");
  return user;
}

export function dashboardPathFor(role: UserRole): string {
  switch (role) {
    case "admin":
      return "/dashboard/admin";
    case "worker":
      return "/dashboard/worker";
    default:
      return "/dashboard/customer";
  }
}

/** Server actions are callable directly, so each one re-checks the session and role. */
export async function assertRole(role: UserRole | UserRole[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new Error("NOT_AUTHENTICATED");
  const allowed = Array.isArray(role) ? role : [role];
  if (!allowed.includes(user.role)) throw new Error("NOT_AUTHORIZED");
  return user;
}
