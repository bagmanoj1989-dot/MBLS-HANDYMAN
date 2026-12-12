/**
 * Supabase API-key inspection.
 *
 * The keys are JWTs (or the newer `sb_publishable_…` / `sb_secret_…` opaque
 * tokens). When a key is rejected with 401 the cause is almost always one of
 * three things, and all three are detectable without printing the secret:
 *
 * 1. the value is not a key at all (truncated, or a project ref pasted twice),
 * 2. it belongs to a different project than the URL,
 * 3. it expired.
 *
 * `keyShape` reports those as booleans plus the non-secret `role` claim, so the
 * health endpoint can explain a 401 precisely. It never returns the signature
 * or the whole key.
 *
 * Alias-free so it can be unit tested directly with `node --test`.
 */

export type KeyShape = {
  present: boolean;
  length: number;
  /** JWT segment count (3 for a well-formed JWT), 0 when not dot-separated. */
  segments: number;
  /** A decodable JWT payload, or a recognised new-style API key prefix. */
  looks_like_key: boolean;
  /** `role` claim when present: "anon", "service_role", or anything else. */
  role: string | null;
  /** Project ref embedded in the URL host, e.g. "abcdefghij" from abcdefghij.supabase.co. */
  project_ref: string | null;
  /** `ref` claim of the key matches the URL's project ref. Null when undecidable. */
  ref_matches_project: boolean | null;
  /** `exp` claim is in the past. Null when the key has no expiry. */
  expired: boolean | null;
};

/** Project ref from a Supabase project URL host. */
export function projectRefFromUrl(url: string): string | null {
  try {
    const host = new URL(url).hostname.toLowerCase();
    const label = host.split(".")[0] ?? "";
    // <ref>.supabase.co — the ref is the first label.
    return /^[a-z0-9-]{6,}$/.test(label) && host.endsWith("supabase.co") ? label : null;
  } catch {
    return null;
  }
}

/** Decode a base64url JWT payload without verifying the signature. */
export function decodeJwtClaims(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const json = Buffer.from(parts[1], "base64url").toString("utf8");
    const parsed: unknown = JSON.parse(json);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Structural report for one key value. Safe to expose: booleans and the role only. */
export function keyShape(rawValue: string, url: string): KeyShape {
  const value = rawValue.trim();
  const projectRef = projectRefFromUrl(url);
  const parts = value.split(".");
  const claims = decodeJwtClaims(value);

  // New-style opaque keys are not JWTs but are still valid credentials.
  const opaquePrefix = /^sb_(publishable|secret)_/i.test(value);
  const looksLikeKey = Boolean(claims) || opaquePrefix;

  const refClaim = typeof claims?.ref === "string" ? claims.ref : null;
  const roleClaim = typeof claims?.role === "string" ? claims.role : null;
  const expClaim = typeof claims?.exp === "number" ? claims.exp : null;

  return {
    present: value.length > 0,
    length: value.length,
    segments: parts.length === 1 ? 0 : parts.length,
    looks_like_key: looksLikeKey,
    role: roleClaim,
    project_ref: projectRef,
    ref_matches_project: refClaim && projectRef ? refClaim === projectRef : null,
    expired: expClaim === null ? null : expClaim * 1000 < Date.now(),
  };
}

/**
 * True when a key is structurally usable for the given project URL.
 * An opaque key cannot be checked, so it is treated as usable and left to the
 * server to accept or reject.
 */
export function keyMatchesProject(rawValue: string, url: string): boolean {
  const shape = keyShape(rawValue, url);
  if (!shape.present || !shape.looks_like_key || shape.expired === true) return false;
  return shape.ref_matches_project !== false;
}
