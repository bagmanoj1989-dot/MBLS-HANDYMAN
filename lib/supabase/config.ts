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
 * Each value has a fallback name, because the same credential arrives under a
 * different key depending on how it was provisioned (the Supabase integration
 * injects SUPABASE_URL / SUPABASE_ANON_KEY, a manual setup uses the
 * NEXT_PUBLIC_* pair). A candidate is only used when it is actually usable, so a
 * malformed value never shadows a good one and never reaches supabase-js —
 * which throws `Invalid supabaseUrl` on anything that is not an http(s) URL.
 *
 * The browser gets its copy through `lib/supabase/client.ts`, which reads the
 * config the root layout serialises into the document (the anon key is a public
 * credential by design; RLS enforces access control).
 */

import { readEnv } from "@/lib/config/env";
import { keyMatchesProject, keyShape, type KeyShape } from "@/lib/config/keys";
import { describeUrlShape, isValidHttpUrl, normalizeProjectUrl, type UrlShape } from "@/lib/config/url";

/** Accepted names for the project URL, in priority order. */
export const SUPABASE_URL_ENV_NAMES = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"] as const;

/** Accepted names for the public (browser-safe) key, in priority order. */
export const SUPABASE_ANON_KEY_ENV_NAMES = ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_ANON_KEY"] as const;

/** The only name for the privileged key — deliberately never aliased. */
export const SUPABASE_SERVICE_ROLE_ENV_NAME = "SUPABASE_SERVICE_ROLE_KEY" as const;

type EnvName = string;

/** First candidate that normalises to a usable http(s) URL. */
function firstUsableUrl(names: readonly EnvName[]): { url: string; source: EnvName | null } {
  for (const name of names) {
    const candidate = normalizeProjectUrl(readEnv(name));
    if (isValidHttpUrl(candidate)) return { url: candidate, source: name };
  }
  // Nothing usable: expose the first non-empty candidate so diagnostics can
  // describe what is stored, but callers treat it as unconfigured.
  for (const name of names) {
    const candidate = normalizeProjectUrl(readEnv(name));
    if (candidate) return { url: candidate, source: name };
  }
  return { url: "", source: null };
}

/**
 * First key that structurally belongs to the resolved project.
 *
 * A key from another project is rejected with 401 by Supabase, so when two
 * names are available the one whose `ref` claim matches the URL is preferred;
 * a structurally wrong value never wins over a correct one.
 */
function firstKey(names: readonly EnvName[], url: string): { key: string; source: EnvName | null } {
  let fallback: { key: string; source: EnvName | null } = { key: "", source: null };

  for (const name of names) {
    const value = readEnv(name);
    if (!value) continue;
    if (!fallback.key) fallback = { key: value, source: name };
    if (keyMatchesProject(value, url)) return { key: value, source: name };
  }

  return fallback;
}

/** Project URL, normalised and without a trailing slash. */
export function supabaseUrl(): string {
  return firstUsableUrl(SUPABASE_URL_ENV_NAMES).url;
}

/** Public anon key — safe for the browser, access is enforced by RLS. */
export function supabaseAnonKey(): string {
  return firstKey(SUPABASE_ANON_KEY_ENV_NAMES, supabaseUrl()).key;
}

/** Service-role key — server only, never serialised into a response. */
export function supabaseServiceRoleKey(): string {
  return readEnv(SUPABASE_SERVICE_ROLE_ENV_NAME);
}

/**
 * A usable project URL. Guards against the common misconfiguration of a value
 * that exists but is not an http(s) URL (a bare project ref, a database
 * connection string, or a pasted placeholder). supabase-js throws on such a
 * value, so it must be rejected here instead of at client construction time —
 * a bad setting should degrade MBLS into setup mode, never crash a page.
 */
export const isValidSupabaseUrl = isValidHttpUrl;

/** Public (browser-safe) Supabase configuration is present and usable. */
export function hasSupabaseEnv(): boolean {
  return isValidSupabaseUrl(supabaseUrl()) && supabaseAnonKey().length > 0;
}

/**
 * Legacy Supabase keys are JWTs (three dot-separated segments). New-style
 * secret keys (`sb_secret_…`) are opaque, and PostgREST rejects them when they
 * arrive as `Authorization: Bearer`, so those must be sent as `apikey` only.
 */
export function serviceRoleKeyIsJwt(): boolean {
  return supabaseServiceRoleKey().split(".").length === 3;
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
  url_source: string | null;
  anon_key_present: boolean;
  anon_key_source: string | null;
  service_role_key_present: boolean;
  url_shape: UrlShape;
  fallback_url_shape: UrlShape;
  anon_key_shape: KeyShape;
  service_role_key_shape: KeyShape;
} {
  const url = firstUsableUrl(SUPABASE_URL_ENV_NAMES);
  const anon = firstKey(SUPABASE_ANON_KEY_ENV_NAMES, url.url);
  const serviceRole = supabaseServiceRoleKey();

  return {
    url_present: SUPABASE_URL_ENV_NAMES.some((name) => readEnv(name).length > 0),
    url_valid: isValidHttpUrl(url.url),
    // Which Settings name supplied the working value (names are not secrets).
    url_source: isValidHttpUrl(url.url) ? url.source : null,
    anon_key_present: anon.key.length > 0,
    anon_key_source: anon.source,
    service_role_key_present: supabaseServiceRoleKey().length > 0,
    // Shape only — never the value, which may hold a credential if mis-pasted.
    url_shape: describeUrlShape(readEnv("NEXT_PUBLIC_SUPABASE_URL")),
    fallback_url_shape: describeUrlShape(readEnv("SUPABASE_URL")),
    // Explains a 401 without revealing the key: role claim, project match, expiry.
    anon_key_shape: keyShape(anon.key, url.url),
    service_role_key_shape: keyShape(serviceRole, url.url),
  };
}

export type PublicSupabaseConfig = { url: string; anonKey: string };

/** Browser-safe subset, or null when the project is not connected yet. */
export function publicSupabaseConfig(): PublicSupabaseConfig | null {
  const url = supabaseUrl();
  const anonKey = supabaseAnonKey();
  return isValidHttpUrl(url) && anonKey ? { url, anonKey } : null;
}

export { envPresence, hasEnv, readEnv } from "@/lib/config/env";
export {
  OPTIONAL_ENV_NAMES,
  PAYMENT_ENV_NAMES,
  REQUIRED_ENV_NAMES,
  REQUIRED_ENV_NAMES as REQUIRED_ENV_VARS,
  PAYMENT_ENV_NAMES as PAYMENT_ENV_VARS,
} from "@/lib/config/env";
