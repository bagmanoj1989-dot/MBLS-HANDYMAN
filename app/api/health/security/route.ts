import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { keyShape } from "@/lib/config/keys";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  hasServiceRole,
  hasSupabaseEnv,
  serviceRoleKeyIsJwt,
  supabaseAnonKey,
  supabaseServiceRoleKey,
  supabaseUrl,
} from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Supabase security diagnostics.
 *
 * Answers one question with evidence and without secrets: does the server-side
 * privileged client really act as `service_role`, and is Row Level Security
 * still preventing anonymous visitors from reading customer, worker and
 * payment data?
 *
 * The response contains booleans, error codes and the non-secret `role` claim
 * only. Key values, tokens and row contents are never included. The route is
 * read-only: it issues HEAD count requests and never inserts, updates or
 * deletes, and it never alters a policy.
 */

const SENSITIVE_TABLES = [
  "profiles",
  "bookings",
  "payments",
  "payouts",
  "bank_accounts",
  "refunds",
  "audit_logs",
  "platform_settings",
] as const;

/** Public by design: catalogue, worker directory and reviews. */
const PUBLIC_TABLES = [
  "service_categories",
  "worker_profiles",
  "worker_services",
  "reviews",
] as const;

type TableResult = {
  table: string;
  /** Anonymous call was denied or returned no rows. */
  anon_blocked: boolean;
  anon_error_code: string | null;
  /** The privileged client could run the same read. */
  service_role_readable: boolean;
  service_role_error_code: string | null;
};

function redact(message: string | undefined, secrets: string[]): string | null {
  if (!message) return null;
  let text = message.slice(0, 160);
  for (const secret of secrets) {
    if (secret && secret.length > 6) text = text.split(secret).join("[redacted]");
  }
  return text;
}

async function countRows(client: SupabaseClient, table: string) {
  const { count, error } = await client
    .from(table)
    .select("*", { count: "exact", head: true });
  return { count: count ?? 0, error };
}

export async function GET() {
  const url = supabaseUrl();
  const serviceKey = supabaseServiceRoleKey();
  const secrets = [supabaseAnonKey(), serviceKey];
  const shape = keyShape(serviceKey, url);

  const body = {
    ok: false,
    reason: null as string | null,
    key_identity: {
      jwt: serviceRoleKeyIsJwt(),
      looks_like_key: shape.looks_like_key,
      role: shape.role,
      expected_role: "service_role",
      ref_matches_project: shape.ref_matches_project,
      expired: shape.expired,
    },
    service_role: {
      configured: hasServiceRole(),
      authenticates_as_service_role: false,
      bypasses_rls: false,
      tables_readable: 0,
    },
    rls: {
      sensitive_tables_checked: 0,
      sensitive_tables_enforced: 0,
      exposed_tables: [] as string[],
    },
    tables: [] as TableResult[],
    public_tables: [] as { table: string; anon_accessible: boolean }[],
  };

  if (!hasSupabaseEnv() || !hasServiceRole()) {
    body.reason = "supabase_env_incomplete";
    return NextResponse.json(body, { status: 503 });
  }

  const anon = createClient(url, supabaseAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createSupabaseAdminClient();

  for (const table of SENSITIVE_TABLES) {
    const anonRead = await countRows(anon, table);
    const serviceRead = admin ? await countRows(admin, table) : null;

    const anonBlocked = Boolean(anonRead.error) || anonRead.count === 0;
    const serviceReadable = serviceRead !== null && !serviceRead.error;

    body.tables.push({
      table,
      anon_blocked: anonBlocked,
      anon_error_code: anonRead.error?.code ?? null,
      service_role_readable: serviceReadable,
      service_role_error_code: serviceRead?.error
        ? redact(serviceRead.error.message, secrets)
        : null,
    });

    body.rls.sensitive_tables_checked += 1;
    if (anonBlocked) body.rls.sensitive_tables_enforced += 1;
    else body.rls.exposed_tables.push(table);

    if (serviceReadable) body.service_role.tables_readable += 1;
    if (serviceReadable && anonBlocked) body.service_role.bypasses_rls = true;
  }

  for (const table of PUBLIC_TABLES) {
    const anonRead = await countRows(anon, table);
    body.public_tables.push({ table, anon_accessible: !anonRead.error });
  }

  // A JWT must carry role=service_role; an opaque secret key has no claims, so
  // the decisive evidence there is that it performs reads anonymous cannot.
  const roleProvesService = serviceRoleKeyIsJwt()
    ? shape.role === "service_role"
    : shape.looks_like_key;

  body.service_role.authenticates_as_service_role =
    roleProvesService && body.service_role.bypasses_rls;

  body.ok =
    body.service_role.authenticates_as_service_role &&
    body.rls.exposed_tables.length === 0;

  if (!body.service_role.authenticates_as_service_role) {
    body.reason = "service_role_not_proven";
  } else if (body.rls.exposed_tables.length > 0) {
    body.reason = "rls_exposure_detected";
  }

  return NextResponse.json(body, { status: body.ok ? 200 : 503 });
}
