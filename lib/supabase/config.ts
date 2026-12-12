/**
 * Central place for environment-driven configuration.
 * Nothing here is secret at rest: the service-role key is only read on the server.
 *
 * The Supabase trio below is the only required configuration. Payment credentials
 * and the canonical app URL are optional and resolved through `lib/config/env`
 * and `lib/config/app-url`, so a deployment without them still boots and serves.
 */

export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
export const SUPABASE_ANON_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
export const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();

/** Public (browser-safe) Supabase configuration is present. */
export function hasSupabaseEnv(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

/** Server-only privileged configuration is present. */
export function hasServiceRole(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
}

export { envPresence, hasEnv, readEnv } from "@/lib/config/env";
export {
  OPTIONAL_ENV_NAMES,
  PAYMENT_ENV_NAMES,
  REQUIRED_ENV_NAMES,
  REQUIRED_ENV_NAMES as REQUIRED_ENV_VARS,
  PAYMENT_ENV_NAMES as PAYMENT_ENV_VARS,
} from "@/lib/config/env";
