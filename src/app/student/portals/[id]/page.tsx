import { notFound } from "next/navigation";
import { requireUser } from "@/lib/api/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireUser(); const { id } = await params; const admin = getSupabaseAdminClient();
  const { data: session } = await admin.from("academic_sessions").select("*,departments!inner(timezone)").eq("id", id).maybeSingle();
  if (!session) notFound();
  const staff = actor.roles.some((r) => r.role === "super_admin" || (r.role === "chairman" && r.departmentId === session.department_id));
  const [{ data: member }, { data: teacher }] = await Promise.all([
    admin.from("session_members").select("status").eq("session_id", id).eq("student_user_id", actor.user.id).eq("status", "active").maybeSingle(),
    admin.from("teacher_sessions").select("teacher_user_id").eq("session_id", id).eq("teacher_user_id", actor.user.id).maybeSingle(),
  ]);
  if (!staff && !member && !teacher) notFound();
  let supervisor: { name: string; reason: string } | null = null;
  if (member && actor.roles.some((role) => role.role === "student")) {
    const { data: ownMembership } = await admin.from("group_members").select("group_id").eq("session_id", id).eq("student_user_id", actor.user.id).maybeSingle();
    if (ownMembership) {
      const { data: allocation } = await admin.from("allocations").select("teacher_user_id,reason,override_reason,allocation_runs!inner(status)").eq("group_id", ownMembership.group_id).eq("session_id", id).eq("allocation_runs.status", "published").maybeSingle();
      if (allocation) {
        const { data: profile } = allocation.teacher_user_id ? await admin.from("profiles").select("full_name").eq("user_id", allocation.teacher_user_id).maybeSingle() : { data: null };
        const reason = allocation.override_reason
          ? `Chairman override: ${allocation.override_reason}`
          : allocation.reason.code === "preference" ? `Preference rank ${allocation.reason.rank}`
            : allocation.reason.code === "load_ratio_fallback" ? "Assigned by load ratio and research tag match"
              : allocation.reason.code === "no_preferences_load_ratio" ? "No preferences; assigned by load ratio"
                : "Assigned when capacity remained";
        supervisor = { name: profile?.full_name ?? "Unallocated", reason };
      }
    }
  }
  const rubric = Array.isArray(session.rubric) ? session.rubric as Array<{ name: string; marks: number }> : [];
  const evaluators = (session.evaluator_modes ?? {}) as Record<string, string>;
  const department = session.departments as unknown as { timezone: string };
  const formatDate = (value: string | null) => value ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: department.timezone }).format(new Date(value)) : "Not set";
  return <main className="mx-auto max-w-4xl p-8"><a href={actor.roles.some((r) => r.role === "student") ? "/student" : "/chairman"} className="text-sm text-blue-700">← Dashboard</a><h1 className="mt-4 text-3xl font-bold">{session.name} rules</h1><p className="mt-2 text-slate-600">Batch {session.batch} · {session.status.replace("_", " ")}</p>{member && <p className="mt-3"><a className="font-semibold text-blue-700" href={`/student/portals/${id}/group`}>Manage your thesis group</a></p>}{supervisor && <section className="mt-5 rounded-xl border bg-white p-6"><h2 className="text-xl font-semibold">Supervisor allocation</h2><p className="mt-2">Supervisor: <strong>{supervisor.name}</strong></p><p className="mt-1 text-sm text-slate-600">Reason: {supervisor.reason}</p></section>}<section className="mt-6 rounded-xl border bg-white p-6"><h2 className="text-xl font-semibold">Portal settings</h2><dl className="mt-4 grid gap-3 sm:grid-cols-2"><div><dt className="text-sm text-slate-500">Maximum group size</dt><dd>{session.group_size_limit}</dd></div><div><dt className="text-sm text-slate-500">Minimum teacher preferences</dt><dd>{session.minimum_preferences}</dd></div><div><dt className="text-sm text-slate-500">Ranking</dt><dd>{session.ranking_method === "group_average_cgpa" ? "Group average CGPA" : "Highest member CGPA"}</dd></div><div><dt className="text-sm text-slate-500">Marking</dt><dd>{session.marking_mode === "group" ? "Shared by group" : "Individual"}</dd></div></dl></section><section className="mt-5 rounded-xl border bg-white p-6"><h2 className="text-xl font-semibold">Rubric and evaluators</h2><ul className="mt-3 divide-y">{rubric.map((criterion) => <li key={criterion.name} className="flex justify-between py-2"><span>{criterion.name} <span className="text-sm text-slate-500">· {evaluators[criterion.name] ?? "supervisor"}</span></span><strong>{criterion.marks}</strong></li>)}</ul><p className="mt-2 text-right font-semibold">Total: {rubric.reduce((total, criterion) => total + Number(criterion.marks), 0)}</p></section><section className="mt-5 rounded-xl border bg-white p-6"><h2 className="text-xl font-semibold">Deadlines and retention ({department.timezone})</h2><dl className="mt-3 grid gap-3 sm:grid-cols-2">{[["Group formation", session.group_deadline], ["Preferences", session.preference_deadline], ["Retention", session.retention_date]].map(([label, date]) => <div key={String(label)}><dt className="text-sm text-slate-500">{label}</dt><dd>{formatDate(date as string | null)}</dd></div>)}</dl></section></main>;
}
