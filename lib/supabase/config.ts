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
import { describeUrlShape, isValidHttpUrl, normalizeProjectUrl, type UrlShape } from "@/lib/config/url";

/** Project URL, normalised and without a trailing slash. */
export function supabaseUrl(): string {
  return normalizeProjectUrl(readEnv("NEXT_PUBLIC_SUPABASE_URL"));
}

/** Public anon key — safe for the browser, access is enforced by RLS. */
export function supabaseAnonKey(): string {
  return readEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
}

/** Service-role key — server only, never serialised into a response. */
export function supabaseServiceRoleKey(): string {
  return readEnv("SUPABASE_SERVICE_ROLE_KEY");
}

/**
 * A usable project URL. Guards against the common misconfiguration of a value
 * that exists but is not an http(s) URL (a database connection string, a bare
 * hostname, or a pasted placeholder). supabase-js throws on such a value, so it
 * must be rejected here instead of at client construction time — a bad setting
 * should degrade MBLS into setup mode, never crash a page.
 */
export const isValidSupabaseUrl = isValidHttpUrl;

/** Public (browser-safe) Supabase configuration is present and usable. */
export function hasSupabaseEnv(): boolean {
  return isValidSupabaseUrl(supabaseUrl()) && supabaseAnonKey().length > 0;
}

/** Server-only privileged configuration is present and usable. */
export function hasServiceRole(): boolean {
  return isValidSupabaseUrl(supabaseUrl()) && supabaseServiceRoleKey().length > 0;
}

/**
 * Boolean-only configuration report for /setup and /api/health.
 * Never includes a value, so it is safe to expose.
 */
export function supabaseConfigDiagnostics(): {
  url_present: boolean;
  url_valid: boolean;
  anon_key_present: boolean;
  service_role_key_present: boolean;
  url_shape: UrlShape;
} {
  const url = supabaseUrl();
  return {
    url_present: url.length > 0,
    url_valid: isValidSupabaseUrl(url),
    anon_key_present: supabaseAnonKey().length > 0,
    service_role_key_present: supabaseServiceRoleKey().length > 0,
    // Shape only — never the value, which may hold a credential if mis-pasted.
    url_shape: describeUrlShape(readEnv("NEXT_PUBLIC_SUPABASE_URL")),
  };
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
