import "server-only";
import { ApiError } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function requireGroup(groupId: string) {
  const admin = getSupabaseAdminClient();
  const { data: group, error } = await admin.from("groups").select("id,session_id,current_stage,name").eq("id", groupId).maybeSingle();
  if (error) throw error;
  if (!group) throw new ApiError(404, "not_found", "Group not found.");
  return group;
}

export async function isAssignedSupervisor(groupId: string, userId: string): Promise<boolean> {
  const admin = getSupabaseAdminClient();
  const { data: runs, error: runError } = await admin.from("allocation_runs").select("id").eq("status", "published");
  if (runError) throw runError;
  const runIds = (runs ?? []).map((run) => run.id);
  if (!runIds.length) return false;
  const { data, error } = await admin.from("allocations").select("id").eq("group_id", groupId).eq("teacher_user_id", userId).in("run_id", runIds).limit(1);
  if (error) throw error;
  return Boolean(data?.length);
}

export async function requireSupervisor(groupId: string, userId: string) {
  const group = await requireGroup(groupId);
  if (!await isAssignedSupervisor(groupId, userId)) throw new ApiError(403, "forbidden", "Only the group's assigned supervisor can manage its tasks and stage.");
  return group;
}

export async function requireTaskSupervisor(taskId: string, userId: string) {
  const admin = getSupabaseAdminClient();
  const { data: task, error } = await admin.from("tasks").select("id,group_id").eq("id", taskId).maybeSingle();
  if (error) throw error;
  if (!task) throw new ApiError(404, "not_found", "Task not found.");
  const group = await requireSupervisor(task.group_id, userId);
  return { task, group };
}

export async function isGroupMember(groupId: string, userId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdminClient().from("group_members").select("group_id").eq("group_id", groupId).eq("student_user_id", userId).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}
