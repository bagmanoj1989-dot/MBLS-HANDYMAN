/**
 * URL handling for the Supabase project settings.
 *
 * Kept free of any path aliases or runtime-only imports so the logic can be
 * unit tested directly with `node --test`.
 *
 * A pasted project URL is one of the most common misconfigurations: the value
 * is present, so a naive "is it set?" check passes, but supabase-js then throws
 * `Invalid supabaseUrl` and every request fails. The helpers here repair the
 * unambiguous mistakes and reject anything that is still not an http(s) URL.
 */

/** True only for a usable http/https URL with a host. */
export function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

/**
 * Normalise a pasted project URL:
 * - strips surrounding quotes and whitespace (copy/paste from a dashboard cell)
 * - strips trailing slashes
 * - drops a copied REST/auth/storage/realtime endpoint suffix, keeping the origin
 * - assumes `https://` for a bare host such as `projectref.supabase.co`
 *
 * Anything else is returned unchanged, so validation can reject it instead of
 * silently rewriting an unrelated value.
 */
export function normalizeProjectUrl(raw: string): string {
  let value = raw.trim().replace(/^["'`]+|["'`]+$/g, "").trim();
  if (!value) return "";

  value = value.replace(/\/+$/, "").replace(/\/(rest|auth|storage|realtime)\/v1$/i, "");
  value = value.replace(/\/+$/, "");

  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value) && /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(:\d+)?$/i.test(value)) {
    value = `https://${value}`;
  }

  return value;
}
