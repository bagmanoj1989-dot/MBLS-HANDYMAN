/**
 * Environment access helpers.
 *
 * Only the Supabase trio is required for MBLS to boot and serve customers.
 * Everything else is optional and read by name at runtime:
 *
 * - `NEXT_PUBLIC_APP_URL` — optional canonical URL. When it is absent the app
 *   uses the public URL of the incoming request (the platform-provided host),
 *   so no production domain has to be invented.
 * - the Razorpay names — optional. Online payment stays disabled until
 *   `PAYMENT_ENABLED=true` AND a matching key id/secret pair exist. No
 *   placeholder value is ever assumed or injected.
 */

/** Read an optional variable by name; returns "" when unset. */
export function readEnv(name: string): string {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : "";
}

export function hasEnv(name: string): boolean {
  return readEnv(name).length > 0;
}

/** Read a boolean flag; only the exact word "true" (any case) enables it. */
export function flagEnv(name: string): boolean {
  return readEnv(name).toLowerCase() === "true";
}

/** The only variables without which the application cannot work at all. */
export const REQUIRED_ENV_NAMES = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

/** Optional integration variables — absent values disable the feature, not the app. */
export const OPTIONAL_ENV_NAMES = ["NEXT_PUBLIC_APP_URL"] as const;

/**
 * Razorpay (INR) payment variables.
 *
 * `PAYMENT_ENABLED` is the master switch and is OFF unless it is literally
 * "true": a deployment that only has keys can never charge a customer by
 * accident. `PAYMENT_MODE` is "test" unless it is literally "live", and the key
 * prefix is cross-checked against it (rzp_test_ / rzp_live_).
 */
export const PAYMENT_ENV_NAMES = [
  "PAYMENT_ENABLED",
  "PAYMENT_GATEWAY",
  "PAYMENT_MODE",
  "RAZORPAY_KEY_ID",
  "RAZORPAY_KEY_SECRET",
  "RAZORPAY_WEBHOOK_SECRET",
] as const;

/** Presence map for the setup screen and the health endpoint (never values). */
export function envPresence(): Record<string, boolean> {
  const names = [...REQUIRED_ENV_NAMES, ...OPTIONAL_ENV_NAMES, ...PAYMENT_ENV_NAMES];
  const presence: Record<string, boolean> = {};
  for (const name of names) presence[name] = hasEnv(name);
  return presence;
}
