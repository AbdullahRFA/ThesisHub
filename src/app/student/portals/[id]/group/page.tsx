import { notFound } from "next/navigation";
import { requireRole } from "@/lib/api/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { GroupWorkspace } from "@/components/groups/group-workspace";
import { StudentSubmissions } from "@/components/tasks/student-submissions";
import { EvaluationWorkspace } from "@/components/evaluations/evaluation-workspace";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireRole(["student"]);
  const { id } = await params;
  const admin = getSupabaseAdminClient();
  const [{ data: session }, { data: member }, { data: groupMember }] = await Promise.all([
    admin.from("academic_sessions").select("id,name,group_size_limit,departments!inner(timezone)").eq("id", id).maybeSingle(),
    admin.from("session_members").select("student_user_id").eq("session_id", id).eq("student_user_id", actor.user.id).eq("status", "active").maybeSingle(),
    admin.from("group_members").select("group_id,groups!inner(name)").eq("session_id",id).eq("student_user_id",actor.user.id).maybeSingle(),
  ]);
  if (!session || !member) notFound();
  const department = session.departments as unknown as { timezone: string };
  const {data: tasks}=groupMember ? await admin.from("tasks").select("id,title,stage,deadline,status").eq("group_id",groupMember.group_id).order("created_at") : {data:[]};
  return <main className="mx-auto max-w-3xl p-8"><a href={`/student/portals/${id}`} className="text-sm text-blue-700">← Portal rules</a><h1 className="mt-4 text-3xl font-bold">{session.name} groups</h1><p className="mt-2 text-slate-600">Groups can have up to {session.group_size_limit} {session.group_size_limit === 1 ? "student" : "students"}.</p><GroupWorkspace sessionId={id} currentUserId={actor.user.id} />{groupMember&&<section className="mt-8"><h2 className="text-xl font-semibold">{(groupMember.groups as unknown as {name:string}).name} tasks and submissions</h2><EvaluationWorkspace groupId={groupMember.group_id} timezone={department.timezone} />{(tasks??[]).map(task=><article key={task.id} className="mt-3 rounded-xl border bg-white p-4"><h3 className="font-medium">{task.title} · {task.stage.replaceAll("_"," ")}</h3><p className="text-sm text-slate-600">{task.status}</p>{task.status!=="cancelled"&&<StudentSubmissions taskId={task.id}/>}</article>)}</section>}</main>;
}
