import { RoleDashboard } from "@/lib/auth/dashboard";
import { requireUser } from "@/lib/api/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { GroupTaskWorkspace } from "@/components/tasks/group-task-workspace";
import { EvaluationWorkspace } from "@/components/evaluations/evaluation-workspace";

export default async function Page() {
  const actor = await requireUser();
  const admin = getSupabaseAdminClient();
  const [{ data: allocations }, { data: evaluatorRows }] = await Promise.all([
    admin.from("allocations").select("group_id,reason,override_reason,allocation_runs!inner(status)").eq("teacher_user_id", actor.user.id).eq("allocation_runs.status", "published"),
    admin.from("evaluator_assignments").select("group_id").eq("evaluator_user_id", actor.user.id),
  ]);
  const evaluationGroupIds = new Set((evaluatorRows ?? []).map((row) => row.group_id));
  const groupIds = [...new Set([...(allocations ?? []).map((allocation) => allocation.group_id), ...evaluationGroupIds])];
  const { data: groups } = groupIds.length ? await admin.from("groups").select("id,name,session_id").in("id", groupIds) : { data: [] };
  const sessionIds = [...new Set((groups ?? []).map((group) => group.session_id))];
  const { data: sessions } = sessionIds.length ? await admin.from("academic_sessions").select("id,name,batch,departments!inner(timezone)").in("id", sessionIds) : { data: [] };
  const sessionById = new Map((sessions ?? []).map((session) => [session.id, session]));
  const groupById = new Map((groups ?? []).map((group) => [group.id, group]));
  const assignments = (allocations ?? []).map((allocation) => ({ allocation, group: groupById.get(allocation.group_id) })).filter((item) => item.group);
  const evaluationOnlyGroups = [...evaluationGroupIds].filter((groupId) => !assignments.some(({ group }) => group!.id === groupId)).map((groupId) => groupById.get(groupId)).filter((group) => group !== undefined);
  return <RoleDashboard title="Teacher dashboard" role="Teacher"><h3 className="mt-5 font-semibold">Assigned groups</h3>{assignments.length || evaluationOnlyGroups.length ? <ul className="mt-2 divide-y">{assignments.map(({ allocation, group }) => {
    const session = sessionById.get(group!.session_id);
    const reason = allocation.override_reason ? `Chairman override: ${allocation.override_reason}` : allocation.reason.code === "preference" ? `Preference rank ${allocation.reason.rank}` : allocation.reason.code === "load_ratio_fallback" ? "Load ratio and research tag match" : allocation.reason.code === "no_preferences_load_ratio" ? "No preferences; assigned by load ratio" : "Allocation reason recorded";
    const department = session?.departments as unknown as { timezone: string } | undefined;
    return <li key={allocation.group_id} className="py-3"><p className="font-medium">{group!.name} · {session?.name} ({session?.batch})</p><p className="text-sm text-slate-600">Reason: {reason}</p><GroupTaskWorkspace groupId={group!.id} timezone={department?.timezone ?? "Asia/Dhaka"} />{evaluationGroupIds.has(group!.id) && <EvaluationWorkspace groupId={group!.id} />}</li>;
  })}{evaluationOnlyGroups.map((group) => <li key={group.id} className="py-3"><p className="font-medium">{group.name} · {sessionById.get(group.session_id)?.name}</p><EvaluationWorkspace groupId={group.id} /></li>)}</ul> : <p className="mt-2 text-sm text-slate-600">No groups have been assigned to you yet.</p>}</RoleDashboard>;
}
