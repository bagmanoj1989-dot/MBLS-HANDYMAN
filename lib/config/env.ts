/**
 * Environment access helpers.
 *
 * Only the Supabase trio is required for MBLS to boot and serve customers.
 * Everything else is optional and read by name at runtime:
 *
 * - `NEXT_PUBLIC_APP_URL` — optional canonical URL. When it is absent the app
 *   uses the public URL of the incoming request (the platform-provided host),
 *   so no production domain has to be invented.
 * - the SSLCommerz names — optional. Online payment stays disabled until real
 *   store credentials and a webhook secret are configured. No placeholder
 *   values are ever required or injected.
 */

/** Read an optional variable by name; returns "" when unset. */
export function readEnv(name: string): string {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : "";
}

export function hasEnv(name: string): boolean {
  return readEnv(name).length > 0;
}

/** The only variables without which the application cannot work at all. */
export const REQUIRED_ENV_NAMES = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

/** Optional integration variables — absent values disable the feature, not the app. */
export const OPTIONAL_ENV_NAMES = ["NEXT_PUBLIC_APP_URL"] as const;

/** Online payment credentials. Both values are required before payment is enabled. */
export const PAYMENT_ENV_NAMES = [
  "PAYMENT_GATEWAY",
  "SSLCOMMERZ_STORE_ID",
  "SSLCOMMERZ_STORE_PASSWORD",
  "SSLCOMMERZ_SANDBOX",
  "PAYMENT_WEBHOOK_SECRET",
] as const;

/** Presence map for the setup screen and the health endpoint (never values). */
export function envPresence(): Record<string, boolean> {
  const names = [...REQUIRED_ENV_NAMES, ...OPTIONAL_ENV_NAMES, ...PAYMENT_ENV_NAMES];
  const presence: Record<string, boolean> = {};
  for (const name of names) presence[name] = hasEnv(name);
  return presence;
}
