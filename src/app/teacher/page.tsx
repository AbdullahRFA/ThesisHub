import { RoleDashboard } from "@/lib/auth/dashboard";
import { requireUser } from "@/lib/api/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { GroupTaskWorkspace } from "@/components/tasks/group-task-workspace";
import { EvaluationWorkspace } from "@/components/evaluations/evaluation-workspace";
import { calculateApprovedProgress } from "@/lib/tasks/progress";

export default async function Page() {
  const actor = await requireUser();
  const admin = getSupabaseAdminClient();
  const [{ data: allocations, error: allocationError }, { data: evaluatorRows, error: evaluatorError }] = await Promise.all([
    admin.from("allocations").select("group_id,session_id,reason,override_reason,allocation_runs!inner(status)").eq("teacher_user_id", actor.user.id).eq("allocation_runs.status", "published"),
    admin.from("evaluator_assignments").select("group_id,session_id").eq("evaluator_user_id", actor.user.id),
  ]);
  const groupIds = [...new Set([...(allocations ?? []).map((item) => item.group_id), ...(evaluatorRows ?? []).map((item) => item.group_id)])];
  const supervisorGroupIds = [...new Set((allocations ?? []).map((item) => item.group_id))];
  const sessionIds = [...new Set([...(allocations ?? []).map((item) => item.session_id), ...(evaluatorRows ?? []).map((item) => item.session_id)])];
  const [{ data: groups, error: groupsError }, { data: capacities, error: capacitiesError }] = await Promise.all([
    groupIds.length ? admin.from("groups").select("id,name,session_id,state").in("id", groupIds) : Promise.resolve({ data: [], error: null }),
    sessionIds.length ? admin.from("teacher_sessions").select("session_id,capacity").eq("teacher_user_id", actor.user.id).in("session_id", sessionIds) : Promise.resolve({ data: [], error: null }),
  ]);
  const [{ data: sessions, error: sessionsError }, { data: tasks, error: tasksError }] = await Promise.all([
    sessionIds.length ? admin.from("academic_sessions").select("id,name,batch,departments!inner(timezone)").in("id", sessionIds) : Promise.resolve({ data: [], error: null }),
    groupIds.length ? admin.from("tasks").select("id,group_id,weight,status").in("group_id", groupIds) : Promise.resolve({ data: [], error: null }),
  ]);
  const { data: taskIds, error: taskIdError } = supervisorGroupIds.length ? await admin.from("tasks").select("id").in("group_id", supervisorGroupIds) : { data: [], error: null };
  const { data: pendingSubmissions, error: submissionsError } = taskIds?.length ? await admin.from("submissions").select("id,task_id,version,submitted_at").in("task_id", taskIds.map((task) => task.id)).eq("status", "submitted") : { data: [], error: null };
  const error = allocationError || evaluatorError || groupsError || capacitiesError || sessionsError || tasksError || taskIdError || submissionsError;
  const groupById = new Map((groups ?? []).map((group) => [group.id, group]));
  const sessionById = new Map((sessions ?? []).map((session) => [session.id, session]));
  const allocationByGroup = new Map((allocations ?? []).map((item) => [item.group_id, item]));
  const evaluatorGroupIds = new Set((evaluatorRows ?? []).map((row) => row.group_id));
  const tasksByGroup = new Map<string, Array<{ weight: number | string; status: string }>>(groupIds.map((id) => [id, []]));
  for (const task of tasks ?? []) tasksByGroup.get(task.group_id)?.push(task);
  const averageProgress = groupIds.length ? Math.round(groupIds.reduce((sum, id) => sum + calculateApprovedProgress(tasksByGroup.get(id) ?? []), 0) / groupIds.length * 100) / 100 : 0;
  const capacityTotal = (capacities ?? []).reduce((sum, row) => sum + row.capacity, 0);
  const assignedTotal = allocations?.length ?? 0;
  const capacityPercent = capacityTotal ? Math.round(assignedTotal / capacityTotal * 100) : 0;
  const reviewCount = pendingSubmissions?.length ?? 0;
  return <RoleDashboard title="Teacher dashboard" role="Teacher">
    {error ? <p role="alert" className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-800">Your dashboard could not load. Refresh the page or contact your department administrator.</p> : <>
      <section aria-label="Teacher overview" className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["Assigned groups", groupIds.length], ["Pending reviews", reviewCount], ["Average approved progress", `${averageProgress}%`], ["Capacity used", `${assignedTotal} / ${capacityTotal} (${capacityPercent}%)`]].map(([label, value]) => <article key={String(label)} className="min-w-0 rounded-xl border p-4"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 break-words text-xl font-bold">{value}</p></article>)}</section>
      {groupIds.length === 0 ? <p className="mt-5 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No groups or evaluation assignments are linked to your account yet.</p> : <><h2 className="mt-6 font-semibold">Assigned groups and marking appointments</h2><ul className="mt-2 divide-y">{groupIds.map((groupId) => {
        const group = groupById.get(groupId);
        if (!group) return null;
        const session = sessionById.get(group.session_id);
        const allocation = allocationByGroup.get(groupId);
        const reason = allocation?.override_reason ? `Chairman override: ${allocation.override_reason}` : allocation?.reason.code === "preference" ? `Preference rank ${allocation.reason.rank}` : allocation?.reason.code === "load_ratio_fallback" ? "Load ratio and research tag match" : allocation?.reason.code === "no_preferences_load_ratio" ? "No preferences; assigned by load ratio" : allocation ? "Allocation reason recorded" : "Evaluation appointment";
        const department = session?.departments as unknown as { timezone: string } | undefined;
        return <li key={groupId} className="min-w-0 py-4"><p className="font-medium">{group.name} · {session?.name} ({session?.batch})</p><p className="text-sm text-slate-600">{reason} · approved progress {calculateApprovedProgress(tasksByGroup.get(groupId) ?? [])}%</p>{allocation && <GroupTaskWorkspace groupId={groupId} timezone={department?.timezone ?? "Asia/Dhaka"} />}{evaluatorGroupIds.has(groupId) && <EvaluationWorkspace groupId={groupId} />}</li>;
      })}</ul></>}
    </>}
  </RoleDashboard>;
}
