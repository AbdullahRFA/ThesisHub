import { notFound } from "next/navigation";
import { requireUser } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { MemberRequests } from "@/components/portals/member-requests";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireUser(); const { id } = await params; const admin = getSupabaseAdminClient();
  const { data: session } = await admin.from("academic_sessions").select("id,name,department_id").eq("id", id).maybeSingle();
  if (!session) notFound();
  if (!actor.roles.some((r) => r.role === "super_admin" || (r.role === "chairman" && r.departmentId === session.department_id))) throw new ApiError(403, "forbidden", "You cannot review this portal.");
  const { data } = await admin.from("session_members").select("student_user_id,status,profiles(full_name,email)").eq("session_id", id).eq("status", "pending").order("joined_at");
  return <main className="mx-auto max-w-4xl p-8"><a href="/chairman" className="text-sm text-blue-700">← Chairman dashboard</a><h1 className="mt-4 text-3xl font-bold">Join requests: {session.name}</h1><p className="mt-2 text-slate-600">Confirm students who are not matched to the imported batch roster.</p><MemberRequests sessionId={id} members={(data ?? []) as never} /></main>;
}
