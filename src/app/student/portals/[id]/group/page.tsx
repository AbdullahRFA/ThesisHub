import { notFound } from "next/navigation";
import { requireRole } from "@/lib/api/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { GroupWorkspace } from "@/components/groups/group-workspace";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireRole(["student"]);
  const { id } = await params;
  const admin = getSupabaseAdminClient();
  const [{ data: session }, { data: member }] = await Promise.all([
    admin.from("academic_sessions").select("id,name,group_size_limit").eq("id", id).maybeSingle(),
    admin.from("session_members").select("student_user_id").eq("session_id", id).eq("student_user_id", actor.user.id).eq("status", "active").maybeSingle(),
  ]);
  if (!session || !member) notFound();
  return <main className="mx-auto max-w-3xl p-8"><a href={`/student/portals/${id}`} className="text-sm text-blue-700">← Portal rules</a><h1 className="mt-4 text-3xl font-bold">{session.name} groups</h1><p className="mt-2 text-slate-600">Groups can have up to {session.group_size_limit} {session.group_size_limit === 1 ? "student" : "students"}.</p><GroupWorkspace sessionId={id} currentUserId={actor.user.id} /></main>;
}
