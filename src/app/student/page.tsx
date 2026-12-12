import Link from "next/link";
import { requireRole } from "@/lib/api/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { RoleDashboard } from "@/lib/auth/dashboard";

export default async function Page() {
  const actor = await requireRole(["student"]);
  const admin = getSupabaseAdminClient();
  const { data: memberships } = await admin.from("session_members").select("session_id").eq("student_user_id", actor.user.id).eq("status", "active");
  const ids = (memberships ?? []).map((membership) => membership.session_id);
  const { data: sessions } = ids.length ? await admin.from("academic_sessions").select("id,name,batch,status").in("id", ids).order("created_at", { ascending: false }) : { data: [] };
  return <RoleDashboard title="Student dashboard" role="Student">
    <div className="mt-4 flex gap-4"><Link className="font-semibold text-blue-700" href="/student/join">Join a thesis portal</Link></div>
    <h3 className="mt-6 font-semibold">Your thesis portals</h3>
    {sessions?.length ? <ul className="mt-2 divide-y">{sessions.map((session) => <li key={session.id} className="py-3"><Link className="font-semibold text-blue-700" href={`/student/portals/${session.id}`}>{session.name}</Link><span className="ml-2 text-sm text-slate-500">Batch {session.batch} · {session.status.replace("_", " ")}</span></li>)}</ul> : <p className="mt-2 text-sm text-slate-600">You have not joined an active thesis portal yet.</p>}
  </RoleDashboard>;
}
