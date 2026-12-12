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
 * - removes whitespace and surrounding quotes (copy/paste from a dashboard cell)
 * - strips trailing slashes
 * - drops a copied REST/auth/storage/realtime endpoint suffix, keeping the origin
 * - converts a dashboard link (`supabase.com/dashboard/project/<ref>`) to the API URL
 * - assumes `https://` for a bare host such as `projectref.supabase.co`
 *
 * Anything else is returned unchanged, so validation can reject it instead of
 * silently rewriting an unrelated value (a database connection string, say).
 */
export function normalizeProjectUrl(raw: string): string {
  let value = (raw ?? "").replace(/\s+/g, "").replace(/^["'`]+|["'`]+$/g, "");
  if (!value) return "";

  value = value.replace(/\/+$/, "").replace(/\/(rest|auth|storage|realtime)\/v1$/i, "");
  value = value.replace(/\/+$/, "");

  // A dashboard link still identifies the project — derive the API URL from it.
  const dashboard = /^https?:\/\/(?:www\.)?supabase\.com\/dashboard\/project\/([a-z0-9-]+)/i.exec(value);
  if (dashboard) return `https://${dashboard[1].toLowerCase()}.supabase.co`;

  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value) && /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(:\d+)?$/i.test(value)) {
    value = `https://${value}`;
  }

  return value;
}

/**
 * Structural description of a stored value.
 *
 * Deliberately contains no characters of the value itself: a misconfigured URL
 * field may hold a database connection string or another credential, so only
 * shape facts are safe to return from an endpoint or log.
 */
export type UrlShape = {
  length: number;
  scheme: "https" | "http" | "other" | "none";
  host_looks_like_supabase: boolean;
  dashboard_link: boolean;
  has_whitespace: boolean;
  has_angle_brackets: boolean;
  has_at_sign: boolean;
  has_quotes: boolean;
  path_segments: number;
  usable_after_repair: boolean;
};

export function describeUrlShape(raw: string): UrlShape {
  const value = raw ?? "";
  const schemeMatch = /^([a-z][a-z0-9+.-]*):\/\//i.exec(value);
  const schemeName = schemeMatch ? schemeMatch[1].toLowerCase() : "";

  let host = "";
  let pathSegments = 0;
  try {
    const parsed = new URL(value);
    host = parsed.hostname.toLowerCase();
    pathSegments = parsed.pathname.split("/").filter(Boolean).length;
  } catch {
    host = "";
    pathSegments = 0;
  }

  return {
    length: value.length,
    scheme: schemeName === "https" ? "https" : schemeName === "http" ? "http" : schemeName ? "other" : "none",
    host_looks_like_supabase: host === "supabase.com" || /(^|\.)supabase\.(co|in)$/.test(host),
    dashboard_link: /supabase\.com\/dashboard\/project\//i.test(value),
    has_whitespace: /\s/.test(value),
    has_angle_brackets: /[<>]/.test(value),
    has_at_sign: value.includes("@"),
    has_quotes: /["'`]/.test(value),
    path_segments: pathSegments,
    usable_after_repair: isValidHttpUrl(normalizeProjectUrl(value)),
  };
}
