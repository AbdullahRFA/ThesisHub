import Link from "next/link";
import { requireRole } from "@/lib/api/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { RoleDashboard } from "@/lib/auth/dashboard";
import { calculateApprovedProgress } from "@/lib/tasks/progress";

type TaskRow = { weight: number | string; status: string };
export default async function Page() {
  const actor = await requireRole(["student"]);
  const admin = getSupabaseAdminClient();
  const { data: memberships, error: membershipError } = await admin.from("session_members").select("session_id").eq("student_user_id", actor.user.id).eq("status", "active");
  const sessionIds = (memberships ?? []).map((membership) => membership.session_id);
  const { data: sessions, error: sessionsError } = sessionIds.length ? await admin.from("academic_sessions").select("id,name,batch,status,group_deadline,preference_deadline,departments!inner(timezone)").in("id", sessionIds).order("created_at", { ascending: false }) : { data: [], error: null };
  const { data: membershipsInGroups, error: groupError } = sessionIds.length ? await admin.from("group_members").select("group_id,session_id,groups!inner(id,name,state,current_stage)").eq("student_user_id", actor.user.id).in("session_id", sessionIds) : { data: [], error: null };
  const groupIds = (membershipsInGroups ?? []).map((item) => item.group_id);
  const [{ data: allocations, error: allocationError }, { data: results, error: marksError }, { data: tasks, error: tasksError }] = await Promise.all([
    groupIds.length ? admin.from("allocations").select("group_id,teacher_user_id,allocation_runs!inner(status)").in("group_id", groupIds).eq("allocation_runs.status", "published") : Promise.resolve({ data: [], error: null }),
    groupIds.length ? admin.from("evaluation_results").select("group_id,total,status").in("group_id", groupIds).eq("student_user_id", actor.user.id).in("status", ["published", "amended"]) : Promise.resolve({ data: [], error: null }),
    groupIds.length ? admin.from("tasks").select("group_id,weight,status,deadline,title").in("group_id", groupIds).neq("status", "cancelled") : Promise.resolve({ data: [], error: null }),
  ]);
  const failed = membershipError || sessionsError || groupError || allocationError || marksError || tasksError;
  const { data: assignedTeachers, error: teacherError } = allocations?.length ? await admin.from("profiles").select("user_id,full_name").in("user_id", allocations.map((item) => item.teacher_user_id).filter(Boolean)) : { data: [], error: null };
  const finalError = failed || teacherError;
  const teacherNames = new Map((assignedTeachers ?? []).map((teacher) => [teacher.user_id, teacher.full_name]));
  const allocationByGroup = new Map((allocations ?? []).map((allocation) => [allocation.group_id, allocation]));
  const resultByGroup = new Map((results ?? []).map((result) => [result.group_id, result]));
  const taskByGroup = new Map<string, TaskRow[]>(groupIds.map((id) => [id, []]));
  for (const task of tasks ?? []) taskByGroup.get(task.group_id)?.push(task);
  const formatDate = (value: string | null, timezone: string) => value ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(new Date(value)) : "Not set";
  const groupCount = membershipsInGroups?.length ?? 0;
  return <RoleDashboard title="Student dashboard" role="Student">
    <div className="mt-4"><Link className="font-semibold text-blue-700" href="/student/join">Join a thesis portal</Link></div>
    {finalError ? <p role="alert" className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-800">Your dashboard could not load. Refresh the page; if the problem continues, contact your department administrator.</p> : groupCount === 0 ? <p className="mt-5 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">You have not joined a thesis group yet. Join a portal to get started.</p> : <div className="mt-5 grid gap-4">{(membershipsInGroups ?? []).map((item) => {
      const group = item.groups as unknown as { id: string; name: string; state: string; current_stage: string | null };
      const session = (sessions ?? []).find((row) => row.id === item.session_id);
      if (!session) return null;
      const department = session.departments as unknown as { timezone: string };
      const allocation = allocationByGroup.get(group.id);
      const marks = resultByGroup.get(group.id);
      const progress = calculateApprovedProgress((taskByGroup.get(group.id) ?? []) as TaskRow[]);
      return <article key={group.id} className="min-w-0 rounded-xl border border-slate-200 p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-semibold">{group.name}</h2><p className="text-sm text-slate-600">{session.name} · Batch {session.batch}</p></div><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold capitalize text-blue-800">{group.state}</span></div><dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-slate-500">Supervisor</dt><dd className="font-medium">{allocation ? teacherNames.get(allocation.teacher_user_id) ?? "Unallocated" : "Not published"}</dd></div><div><dt className="text-slate-500">Approved task progress</dt><dd className="font-medium">{progress}%</dd></div><div><dt className="text-slate-500">Group formation deadline</dt><dd>{formatDate(session.group_deadline, department.timezone)}</dd></div><div><dt className="text-slate-500">Preference deadline</dt><dd>{formatDate(session.preference_deadline, department.timezone)}</dd></div><div><dt className="text-slate-500">Published marks</dt><dd className="font-medium">{marks ? `${Number(marks.total).toFixed(2)} / 100` : "Not published"}</dd></div><div><dt className="text-slate-500">Current stage</dt><dd className="capitalize">{group.current_stage?.replaceAll("_", " ") ?? "Not started"}</dd></div></dl><Link href={`/student/portals/${session.id}/group`} className="mt-4 inline-block text-sm font-semibold text-blue-700">Open group workspace</Link></article>;
    })}</div>}
    {(sessions ?? []).length === 0 && !finalError && <p className="mt-5 text-sm text-slate-600">You have not joined an active thesis portal yet.</p>}
  </RoleDashboard>;
}
