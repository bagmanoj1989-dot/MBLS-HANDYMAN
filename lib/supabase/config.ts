/**
 * Runtime Supabase configuration.
 *
 * Values are read by NAME at runtime (`process.env[name]`) rather than through
 * `process.env.NEXT_PUBLIC_*` literals. Next.js inlines NEXT_PUBLIC_* literals
 * into the bundle at build time, and the container image is built without the
 * project's environment, so literal reads produced an empty URL in the deployed
 * container. A dynamic lookup picks up the values the platform injects at
 * runtime, which is what makes one image work in every environment.
 *
 * The browser gets its copy through `lib/supabase/client.ts`, which reads the
 * config the root layout serialises into the document (the anon key is a public
 * credential by design; RLS enforces access control).
 */

import { readEnv } from "@/lib/config/env";

/** Project URL, without a trailing slash. */
export function supabaseUrl(): string {
  return readEnv("NEXT_PUBLIC_SUPABASE_URL").replace(/\/+$/, "");
}

/** Public anon key — safe for the browser, access is enforced by RLS. */
export function supabaseAnonKey(): string {
  return readEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
}

/** Service-role key — server only, never serialised into a response. */
export function supabaseServiceRoleKey(): string {
  return readEnv("SUPABASE_SERVICE_ROLE_KEY");
}

/** Public (browser-safe) Supabase configuration is present. */
export function hasSupabaseEnv(): boolean {
  return Boolean(supabaseUrl() && supabaseAnonKey());
}

/** Server-only privileged configuration is present. */
export function hasServiceRole(): boolean {
  return Boolean(supabaseUrl() && supabaseServiceRoleKey());
}

export type PublicSupabaseConfig = { url: string; anonKey: string };

/** Browser-safe subset, or null when the project is not connected yet. */
export function publicSupabaseConfig(): PublicSupabaseConfig | null {
  const url = supabaseUrl();
  const anonKey = supabaseAnonKey();
  return url && anonKey ? { url, anonKey } : null;
}

export { envPresence, hasEnv, readEnv } from "@/lib/config/env";
export {
  OPTIONAL_ENV_NAMES,
  PAYMENT_ENV_NAMES,
  REQUIRED_ENV_NAMES,
  REQUIRED_ENV_NAMES as REQUIRED_ENV_VARS,
  PAYMENT_ENV_NAMES as PAYMENT_ENV_VARS,
} from "@/lib/config/env";
