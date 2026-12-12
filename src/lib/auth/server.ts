import "server-only";

import { ApiError } from "@/lib/api/errors";
import type { AppRole, AuthContext } from "@/lib/api/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function writeLoginAudit(context: AuthContext): Promise<void> {
  const entries = context.roles.length
    ? context.roles.map(({ departmentId }) => ({
        department_id: departmentId,
        actor_id: context.user.id,
        action: "auth.login",
        record_type: "user",
        record_id: context.user.id,
      }))
    : [{ department_id: null, actor_id: context.user.id, action: "auth.login", record_type: "user", record_id: context.user.id }];
  const { error } = await getSupabaseAdminClient().from("audit_logs").insert(entries);
  if (error) throw new ApiError(500, "internal_error", "Unable to record login.");
}

export async function assignRole(userId: string, role: AppRole, departmentId: string | null): Promise<void> {
  const { error } = await getSupabaseAdminClient().from("user_roles").upsert(
    { user_id: userId, role, department_id: departmentId },
    { onConflict: "user_id,role,department_id" },
  );
  if (error) throw new ApiError(500, "internal_error", "Unable to assign the account role.");
}

export async function removeRole(userId: string, role: AppRole, departmentId: string): Promise<void> {
  const { error } = await getSupabaseAdminClient().from("user_roles")
    .delete().eq("user_id", userId).eq("role", role).eq("department_id", departmentId);
  if (error) throw new ApiError(500, "internal_error", "Unable to update the account role.");
}
