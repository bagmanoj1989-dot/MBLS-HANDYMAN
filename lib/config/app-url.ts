import "server-only";

import { headers } from "next/headers";

import { readEnv } from "@/lib/config/env";

/**
 * Canonical URL resolution without inventing a domain.
 *
 * Order of precedence:
 * 1. `NEXT_PUBLIC_APP_URL` when an operator sets it explicitly.
 * 2. The public URL the platform forwards for the current request
 *    (`x-forwarded-host` / `x-forwarded-proto`, then `Host`).
 * 3. `http://localhost:3000` for local development only.
 */

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?$/;

/** Explicitly configured canonical URL, or "" when the request URL should be used. */
export function configuredAppUrl(): string {
  return readEnv("NEXT_PUBLIC_APP_URL").replace(/\/+$/, "");
}

function originFrom(host: string | null, proto: string | null): string | null {
  const cleanHost = (host ?? "").split(",")[0].trim();
  if (!cleanHost) return null;
  const scheme = proto?.trim() || (LOCAL_HOST.test(cleanHost) ? "http" : "https");
  return `${scheme}://${cleanHost}`.replace(/\/+$/, "");
}

/** Absolute URL for the current server-component/route request. */
export async function resolveAppUrl(): Promise<string> {
  const configured = configuredAppUrl();
  if (configured) return configured;

  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const proto = requestHeaders.get("x-forwarded-proto");
  return originFrom(host, proto) ?? "http://localhost:3000";
}

/** Absolute URL for a route handler that already has the Request object. */
export function appUrlFromRequest(request: Request): string {
  const configured = configuredAppUrl();
  if (configured) return configured;

  const forwardedHost = request.headers.get("x-forwarded-host");
  if (forwardedHost) {
    const fromHeaders = originFrom(forwardedHost, request.headers.get("x-forwarded-proto"));
    if (fromHeaders) return fromHeaders;
  }

  try {
    return new URL(request.url).origin;
  } catch {
    return "http://localhost:3000";
  }
}
