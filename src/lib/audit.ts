import "server-only";

import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export type AuditEntry = {
  departmentId: string | null;
  actorId: string | null;
  action: string;
  recordType: string;
  recordId?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
  reason?: string | null;
};

export async function audit(entry: AuditEntry): Promise<void> {
  const { error } = await getSupabaseAdminClient().from("audit_logs").insert({
    department_id: entry.departmentId,
    actor_id: entry.actorId,
    action: entry.action,
    record_type: entry.recordType,
    record_id: entry.recordId ?? null,
    old_value: entry.oldValue ?? null,
    new_value: entry.newValue ?? null,
    reason: entry.reason ?? null,
  });

  if (error) throw new Error(`Failed to write audit entry: ${error.message}`);
}
