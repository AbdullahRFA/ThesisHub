import "server-only";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { calculateApprovedProgress } from "@/lib/tasks/progress";
import { buildDashboardReport, type PortalReport, type ReportGroup, type ReportTeacher } from "./aggregate";

export async function loadDepartmentReport(departmentId: string, sessionId?: string) {
  const admin = getSupabaseAdminClient();
  let sessionQuery = admin.from("academic_sessions").select("id,name,batch,group_deadline,preference_deadline,retention_date").eq("department_id", departmentId);
  if (sessionId) sessionQuery = sessionQuery.eq("id", sessionId);
  const { data: sessions, error: sessionsError } = await sessionQuery.order("created_at", { ascending: true });
  if (sessionsError) throw sessionsError;
  if (!sessions?.length) return buildDashboardReport([]);
  const sessionIds = sessions.map((session) => session.id);
  const [{ data: groups, error: groupsError }, { data: teacherRows, error: teachersError }, { data: publishedAllocations, error: allocationError }] = await Promise.all([
    admin.from("groups").select("id,name,state,session_id").in("session_id", sessionIds),
    admin.from("teacher_sessions").select("session_id,teacher_user_id,capacity,profiles!inner(full_name)").in("session_id", sessionIds),
    admin.from("allocations").select("group_id,session_id,teacher_user_id,reason,override_reason,allocation_runs!inner(status)").eq("allocation_runs.status", "published").in("session_id", sessionIds),
  ]);
  if (groupsError || teachersError || allocationError) throw groupsError || teachersError || allocationError;
  const groupIds = (groups ?? []).map((group) => group.id);
  const [{ data: tasks, error: tasksError }, { data: results, error: resultsError }] = await Promise.all([
    groupIds.length ? admin.from("tasks").select("group_id,weight,status").in("group_id", groupIds) : Promise.resolve({ data: [], error: null }),
    groupIds.length ? admin.from("evaluation_results").select("group_id,student_user_id,total,status,profiles!inner(full_name)").in("group_id", groupIds).in("status", ["published", "amended"]) : Promise.resolve({ data: [], error: null }),
  ]);
  if (tasksError || resultsError) throw tasksError || resultsError;
  const groupMap = new Map((groups ?? []).map((group) => [group.id, group]));
  const sessionMap = new Map(sessions.map((session) => [session.id, session]));
  const allocationMap = new Map((publishedAllocations ?? []).map((allocation) => [allocation.group_id, allocation]));
  const tasksByGroup = new Map<string, Array<{ weight: number | string; status: string }>>(groupIds.map((id) => [id, []]));
  for (const task of tasks ?? []) tasksByGroup.get(task.group_id)?.push(task);
  const resultsByGroup = new Map<string, Array<{ studentName: string; total: number; status: string }>>(groupIds.map((id) => [id, []]));
  for (const result of results ?? []) resultsByGroup.get(result.group_id)?.push({ studentName: (result.profiles as unknown as { full_name: string }).full_name, total: Number(result.total), status: result.status });
  const portals: PortalReport[] = sessions.map((session) => {
    const portalGroups: ReportGroup[] = (groups ?? []).filter((group) => group.session_id === session.id).map((group) => {
      const allocation = allocationMap.get(group.id);
      const profile = allocation?.teacher_user_id ? (teacherRows ?? []).find((teacher) => teacher.teacher_user_id === allocation.teacher_user_id && teacher.session_id === session.id)?.profiles as unknown as { full_name: string } | undefined : undefined;
      return {
        id: group.id, name: group.name, state: group.state, sessionId: session.id, sessionName: session.name, batch: session.batch,
        teacherId: allocation?.teacher_user_id ?? null, teacherName: profile?.full_name ?? "Unallocated",
        allocationReason: allocation?.override_reason ?? (allocation?.reason ? JSON.stringify(allocation.reason) : undefined),
        progress: calculateApprovedProgress(tasksByGroup.get(group.id) ?? []),
        deadlines: [{ label: "Group formation", date: session.group_deadline }, { label: "Preferences", date: session.preference_deadline }, { label: "Retention", date: session.retention_date }],
        marks: resultsByGroup.get(group.id) ?? [],
      };
    });
    const teachers: ReportTeacher[] = (teacherRows ?? []).filter((teacher) => teacher.session_id === session.id).map((teacher) => ({
      id: teacher.teacher_user_id, name: (teacher.profiles as unknown as { full_name: string }).full_name, sessionId: session.id, sessionName: session.name,
      capacity: teacher.capacity, load: portalGroups.filter((group) => group.teacherId === teacher.teacher_user_id).length,
    }));
    return { id: session.id, name: session.name, batch: session.batch, groups: portalGroups, teachers };
  });
  return buildDashboardReport(portals);
}
