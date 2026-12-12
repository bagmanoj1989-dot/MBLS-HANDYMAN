import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import {
  hasServiceRole,
  hasSupabaseEnv,
  serviceRoleKeyIsJwt,
  supabaseAnonKey,
  supabaseConfigDiagnostics,
  supabaseServiceRoleKey,
  supabaseUrl,
} from "@/lib/supabase/config";
import { appUrlFromRequest, configuredAppUrl } from "@/lib/config/app-url";
import { PAYMENT_ENV_NAMES, envPresence } from "@/lib/config/env";
import { getGatewayLabel, paymentGatewayConfigured } from "@/lib/payments/gateway";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Safe configuration health check.
 *
 * Reports only booleans, counts and provider error codes — never a key, token,
 * connection string or user record. Safe to expose publicly and safe to call
 * while the project is still unconfigured.
 *
 * A missing payment gateway is NOT a failure: online payment is an optional
 * feature and stays disabled until genuine credentials exist.
 */

type ProbeError = { code: string; message: string } | null;

function sanitize(message: string | undefined, secrets: string[]): string {
  let text = (message ?? "").slice(0, 200);
  for (const secret of secrets) {
    if (secret && secret.length > 6) text = text.split(secret).join("[redacted]");
  }
  return text;
}

function probeError(error: { code?: string; message?: string } | null, secrets: string[]): ProbeError {
  if (!error) return null;
  return {
    code: error.code ?? "unknown",
    message: sanitize(error.message, secrets),
  };
}

const secrets = () => [supabaseAnonKey(), supabaseServiceRoleKey()];

export async function GET(request: Request) {
  const presence = envPresence();
  const configuredUrl = configuredAppUrl();
  const resolvedUrl = appUrlFromRequest(request);
  const paymentMissing = PAYMENT_ENV_NAMES.filter((name) => !presence[name]);

  const env = {
    NEXT_PUBLIC_SUPABASE_URL: presence.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: presence.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: presence.SUPABASE_SERVICE_ROLE_KEY,
  };

  // Booleans only: whether each name exists and whether the URL is usable.
  // A name can be present yet unusable (not an http/https URL), which is the
  // single most common Supabase misconfiguration and used to crash the app.
  const config = supabaseConfigDiagnostics();

  const body = {
    service: "MBLS",
    env,
    config,
    app_url: {
      resolved: resolvedUrl,
      source: configuredUrl ? "env" : "request",
    },
    payments: {
      provider: getGatewayLabel(),
      enabled: paymentGatewayConfigured(),
      // Missing names disable checkout only; the rest of MBLS keeps working.
      missing: paymentMissing,
      online_payments: paymentGatewayConfigured() ? "enabled" : "disabled",
    },
    database: {
      configured: hasSupabaseEnv(),
      reachable: false,
      schema_ready: false,
      catalogue_table: null as string | null,
      category_count: null as number | null,
      error: null as ProbeError,
    },
    service_role: {
      configured: hasServiceRole(),
      valid: false,
      can_read_profiles: false,
      http_status: null as number | null,
      error: null as ProbeError,
    },
    auth: {
      configured: hasSupabaseEnv(),
      reachable: false,
      email_provider: false,
      phone_provider: false,
      signups_enabled: null as boolean | null,
      error: null as ProbeError,
    },
  };

  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      {
        ...body,
        ok: false,
        status: config.url_present && !config.url_valid ? "invalid_config" : "not_configured",
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  const url = supabaseUrl();
  const anonKey = supabaseAnonKey();
  const anon = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });


  // 1. REST + schema reachability with the public (RLS-bound) key.
  try {
    // The catalogue lives in public.service_categories (seeded by
    // 0002_seed_categories.sql). The readable `categories` view is used as a
    // fallback so a grant gap still reports a count instead of a bare failure.
    for (const table of ["service_categories", "categories"]) {
      const { count, error } = await anon
        .from(table)
        .select("id", { count: "exact", head: true });
      if (error) {
        body.database.error = probeError(error, secrets());
        continue;
      }
      body.database.reachable = true;
      body.database.schema_ready = true;
      body.database.catalogue_table = table;
      body.database.category_count = count ?? 0;
      body.database.error = null;
      break;
    }
  } catch (error) {
    body.database.error = {
      code: "fetch_failed",
      message: sanitize(error instanceof Error ? error.message : String(error), secrets()),
    };
  }

  // 2. Auth service settings (public endpoint, key sent as a header only).
  try {
    const response = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: anonKey, authorization: `Bearer ${anonKey}` },
      cache: "no-store",
    });
    if (!response.ok) {
      body.auth.error = { code: `http_${response.status}`, message: "Auth settings endpoint rejected the anon key" };
    } else {
      const settings = (await response.json()) as {
        external?: Record<string, boolean>;
        disable_signup?: boolean;
      };
      body.auth.reachable = true;
      body.auth.email_provider = Boolean(settings.external?.email);
      body.auth.phone_provider = Boolean(settings.external?.phone);
      body.auth.signups_enabled = settings.disable_signup === true ? false : true;
    }
  } catch (error) {
    body.auth.error = {
      code: "fetch_failed",
      message: sanitize(error instanceof Error ? error.message : String(error), secrets()),
    };
  }

  // 3. Service-role key validity, using the same header policy as the admin
  //    client: opaque secret keys travel as `apikey` only, JWT keys as Bearer.
  if (hasServiceRole()) {
    const serviceKey = supabaseServiceRoleKey();
    try {
      const headers: Record<string, string> = { apikey: serviceKey };
      if (serviceRoleKeyIsJwt()) headers.authorization = `Bearer ${serviceKey}`;
      const response = await fetch(`${url}/rest/v1/profiles?select=id&limit=1`, {
        headers,
        cache: "no-store",
      });
      body.service_role.http_status = response.status;
      if (response.ok) {
        body.service_role.valid = true;
        body.service_role.can_read_profiles = true;
      } else {
        const detail = sanitize(await response.text(), secrets());
        body.service_role.error = {
          code: `http_${response.status}`,
          message: detail || "Service role key was rejected by Supabase",
        };
      }
    } catch (error) {
      body.service_role.error = {
        code: "fetch_failed",
        message: sanitize(error instanceof Error ? error.message : String(error), secrets()),
      };
    }
  }

  const ok =
    body.database.reachable &&
    body.database.schema_ready &&
    body.auth.reachable &&
    (!body.service_role.configured || body.service_role.valid);

  return NextResponse.json(
    { ...body, ok, status: ok ? "healthy" : "degraded" },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
