import { ReportLinks } from "@/components/reports/report-links";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { PortalControls } from "@/components/portals/portal-controls";
import { TeacherEnrolment } from "@/components/portals/teacher-enrolment";
import { ChairmanGroups } from "@/components/groups/chairman-groups";
import { AllocationWorkspace } from "@/components/allocation/allocation-workspace";
import { EvaluatorAppointments } from "@/components/evaluations/evaluator-appointments";
import { EvaluationPublication } from "@/components/evaluations/evaluation-publication";
import { RetentionExport } from "@/components/retention/retention-export";
import { RetentionDeletion } from "@/components/retention/retention-deletion";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireUser(); const { id } = await params; const admin = getSupabaseAdminClient();
  const { data } = await admin.from("academic_sessions").select("id,name,batch,department_id,status,group_size_limit,minimum_preferences,default_capacity,rubric,evaluator_modes,retention_date").eq("id", id).maybeSingle();
  if (!data) notFound();
  if (!actor.roles.some((r) => r.role === "super_admin" || (r.role === "chairman" && r.departmentId === data.department_id))) throw new ApiError(403, "forbidden", "You cannot manage this portal.");
  const { data: department } = await admin.from("departments").select("timezone").eq("id", data.department_id).single();
  const [{ data: teachers }, { data: enrolled }, { data: groupRows }, { data: allocationRows }, { data: appointmentRows }] = await Promise.all([
    admin.from("teacher_profiles").select("user_id,profiles!inner(full_name,email)").eq("department_id", data.department_id),
    admin.from("teacher_sessions").select("teacher_user_id,capacity,available").eq("session_id", id),
    admin.from("groups").select("id,name,state").eq("session_id", id).in("state", ["assigned", "completed"]),
    admin.from("allocations").select("group_id,teacher_user_id,allocation_runs!inner(status)").eq("session_id", id).eq("allocation_runs.status", "published"),
    admin.from("evaluator_assignments").select("group_id,criterion,evaluator_user_id").eq("session_id", id),
  ]);
  const mappedTeachers = (teachers ?? []).map((teacher) => { const profile = teacher.profiles as unknown as { full_name: string; email: string }; return { user_id: teacher.user_id, full_name: profile.full_name, email: profile.email }; });
  const enrolledById = new Map((enrolled ?? []).map((row) => [row.teacher_user_id, row]));
  const allocationTeachers = mappedTeachers.filter((teacher) => enrolledById.has(teacher.user_id)).map((teacher) => ({ user_id: teacher.user_id, full_name: teacher.full_name, available: Boolean(enrolledById.get(teacher.user_id)?.available) }));
  const groupById = new Map((groupRows ?? []).map((group) => [group.id, group]));
  const supervisorByGroup = new Map<string, string>();
  for (const allocation of allocationRows ?? []) if (allocation.teacher_user_id) supervisorByGroup.set(allocation.group_id, allocation.teacher_user_id);
  const appointmentMap = new Map<string, Record<string, string[]>>();
  for (const appointment of appointmentRows ?? []) {
    const criteria = appointmentMap.get(appointment.group_id) ?? {};
    criteria[appointment.criterion] = [...(criteria[appointment.criterion] ?? []), appointment.evaluator_user_id];
    appointmentMap.set(appointment.group_id, criteria);
  }
  const appointmentGroups = [...supervisorByGroup].flatMap(([groupId, supervisorId]) => {
    const group = groupById.get(groupId);
    return group?.state === "assigned" ? [{ id: group.id, name: group.name, supervisorId, assignments: appointmentMap.get(groupId) ?? {} }] : [];
  });
  const criteria = Array.isArray(data.rubric) ? data.rubric as Array<{ name: string; marks: number }> : [];
  const modes = (data.evaluator_modes ?? {}) as Record<string, "supervisor" | "others" | "both">;
  const appointmentTeachers = mappedTeachers.filter((teacher) => enrolledById.has(teacher.user_id)).map((teacher) => ({ id: teacher.user_id, name: teacher.full_name }));
  return <main className="mx-auto max-w-4xl p-8"><a href="/chairman" className="text-sm text-blue-700">← Chairman dashboard</a><h1 className="mt-4 text-3xl font-bold">{data.name}</h1><p className="mt-2 text-slate-600">Batch {data.batch} · {data.status} · Groups up to {data.group_size_limit} · Minimum preferences {data.minimum_preferences} · Default teacher capacity {data.default_capacity}</p>{actor.roles.some((role) => role.role === "chairman" && role.departmentId === data.department_id) && <><PortalControls sessionId={id} status={data.status} retentionDate={data.retention_date} timezone={department?.timezone ?? "UTC"} /><RetentionExport sessionId={id} /><RetentionDeletion sessionId={id} sessionName={data.name} status={data.status} /></>}<TeacherEnrolment sessionId={id} defaultCapacity={data.default_capacity} teachers={mappedTeachers} enrolledIds={(enrolled ?? []).map((row) => row.teacher_user_id)} /><ChairmanGroups sessionId={id} /><AllocationWorkspace sessionId={id} teachers={allocationTeachers} /><EvaluatorAppointments sessionId={id} criteria={criteria} groups={appointmentGroups} teachers={appointmentTeachers} modes={modes} /><EvaluationPublication groups={(groupRows ?? []).map((group) => ({ id: group.id, name: group.name, state: group.state }))} /><ReportLinks sessionId={id} /></main>;
}
