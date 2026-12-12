import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  hasServiceRole,
  serviceRoleKeyIsJwt,
  supabaseServiceRoleKey,
  supabaseUrl,
} from "./config";

/**
 * Privileged client. Bypasses RLS — only ever import this from server-side code
 * (route handlers, server actions) after the caller has been authorised.
 */
let cached: SupabaseClient | null = null;

/**
 * New-style Supabase secret keys (`sb_secret_…`) are opaque rather than JWTs.
 * supabase-js mirrors the key into `Authorization: Bearer`, which PostgREST
 * answers with an empty-body 401, so those keys are sent as `apikey` only and
 * the gateway resolves the privileged role from that header.
 */
function apikeyOnlyFetch(key: string) {
  return (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const headers = new Headers(init?.headers);
    headers.delete("authorization");
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };
}

export function createSupabaseAdminClient(): SupabaseClient | null {
  if (!hasServiceRole()) return null;
  if (cached) return cached;

  const key = supabaseServiceRoleKey();

  cached = createClient(supabaseUrl(), key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { "X-Client-Info": "mbls-server" },
      // Opaque secret keys must not be mirrored into the Authorization header.
      ...(serviceRoleKeyIsJwt() ? {} : { fetch: apikeyOnlyFetch(key) }),
    },
  });
  return cached;
}
