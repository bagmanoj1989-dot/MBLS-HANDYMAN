/**
 * Central place for environment-driven configuration.
 * Nothing here is secret at rest: the service-role key is only read on the server.
 */

export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
export const SUPABASE_ANON_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
export const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();

export const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ??
  (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000")
).replace(/\/$/, "");

/** Public (browser-safe) Supabase configuration is present. */
export function hasSupabaseEnv(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

/** Server-only privileged configuration is present. */
export function hasServiceRole(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
}

export const REQUIRED_ENV_VARS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

export const PAYMENT_ENV_VARS = [
  "PAYMENT_GATEWAY",
  "SSLCOMMERZ_STORE_ID",
  "SSLCOMMERZ_STORE_PASSWORD",
  "SSLCOMMERZ_SANDBOX",
  "PAYMENT_WEBHOOK_SECRET",
] as const;

export function envPresence(): Record<string, boolean> {
  return {
    NEXT_PUBLIC_SUPABASE_URL: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    SUPABASE_SERVICE_ROLE_KEY: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    PAYMENT_GATEWAY: Boolean(process.env.PAYMENT_GATEWAY),
    SSLCOMMERZ_STORE_ID: Boolean(process.env.SSLCOMMERZ_STORE_ID),
    SSLCOMMERZ_STORE_PASSWORD: Boolean(process.env.SSLCOMMERZ_STORE_PASSWORD),
    SSLCOMMERZ_SANDBOX: Boolean(process.env.SSLCOMMERZ_SANDBOX),
    PAYMENT_WEBHOOK_SECRET: Boolean(process.env.PAYMENT_WEBHOOK_SECRET),
    NEXT_PUBLIC_APP_URL: Boolean(process.env.NEXT_PUBLIC_APP_URL),
  };
}
