import "server-only";

import { createSupabaseAdminClient } from "./supabase/admin";

export type AuditEntry = {
  actorId: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
};

/**
 * Audit trail for privileged actions. Never throws: a failed audit write must not
 * break the business operation, but it is logged to the server console.
 */
export async function logAudit(entry: AuditEntry): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    console.warn("[audit] skipped (no service role configured):", entry.action);
    return;
  }
  const { error } = await admin.from("audit_logs").insert({
    actor_id: entry.actorId,
    actor_role: entry.actorRole,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId ?? null,
    metadata: entry.metadata ?? null,
  });
  if (error) console.error("[audit] insert failed:", error.message);
}

/** Alias used by the server actions. */
export const writeAudit = logAudit;
