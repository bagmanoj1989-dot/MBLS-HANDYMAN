import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { hasServiceRole, supabaseServiceRoleKey, supabaseUrl } from "./config";

/**
 * Privileged client. Bypasses RLS — only ever import this from server-side code
 * (route handlers, server actions) after the caller has been authorised.
 */
let cached: SupabaseClient | null = null;

export function createSupabaseAdminClient(): SupabaseClient | null {
  if (!hasServiceRole()) return null;
  if (cached) return cached;

  cached = createClient(supabaseUrl(), supabaseServiceRoleKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { "X-Client-Info": "mbls-server" } },
  });
  return cached;
}
