import { NextResponse } from "next/server";
import { requireRole, requireUser } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { createGroupSchema } from "@/lib/groups/schemas";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const actor = await requireUser(request);
    const sessionId = new URL(request.url).searchParams.get("sessionId");
    if (!sessionId) throw new ApiError(400, "bad_request", "sessionId is required.");
    const admin = getSupabaseAdminClient();
    const { data: session } = await admin.from("academic_sessions").select("id,department_id,group_size_limit,status,group_deadline,preference_deadline").eq("id", sessionId).maybeSingle();
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    const staff = actor.roles.some((r) => r.role === "super_admin" || (r.role === "chairman" && r.departmentId === session.department_id));
    const { data: activeMember } = await admin.from("session_members").select("student_user_id").eq("session_id", sessionId).eq("student_user_id", actor.user.id).eq("status", "active").maybeSingle();
    if (!staff && !activeMember) throw new ApiError(403, "forbidden", "You are not an active member of this portal.");

    let groupQuery = admin.from("groups").select("id,session_id,name,state,current_stage,created_by,confirmed_at,created_at").eq("session_id", sessionId).order("created_at");
    if (!staff) {
      const { data: ownMemberships } = await admin.from("group_members").select("group_id").eq("session_id", sessionId).eq("student_user_id", actor.user.id);
      const ownGroupIds = (ownMemberships ?? []).map((row) => row.group_id);
      groupQuery = ownGroupIds.length ? groupQuery.in("id", ownGroupIds) : groupQuery.eq("id", "00000000-0000-0000-0000-000000000000");
    }
    const { data: groups, error } = await groupQuery;
    if (error) throw error;
    const ids = (groups ?? []).map((group) => group.id);
    const { data: sessionGroupIds } = await admin.from("groups").select("id").eq("session_id", sessionId);
    const expiringIds = (sessionGroupIds ?? []).map((group) => group.id);
    if (expiringIds.length) await admin.from("invitations").update({ status: "expired", responded_at: new Date().toISOString() }).eq("status", "pending").lte("expires_at", new Date().toISOString()).in("group_id", expiringIds);
    const [{ data: members }, { data: ownInvitations }, { data: incomingInvitations }, { data: sessionRoster }, { data: allMemberships }] = await Promise.all([
      ids.length ? admin.from("group_members").select("group_id,student_user_id,joined_at,profiles!inner(full_name,email)").in("group_id", ids) : Promise.resolve({ data: [] as Array<{ group_id: string; student_user_id: string; joined_at: string; profiles: unknown }> }),
      ids.length ? admin.from("invitations").select("id,group_id,invitee_user_id,invited_by,status,expires_at,created_at").in("group_id", ids) : Promise.resolve({ data: [] as Array<{ id: string; group_id: string; invitee_user_id: string; invited_by: string; status: string; expires_at: string | null; created_at: string }> }),
      staff ? Promise.resolve({ data: [] as Array<{ id: string; group_id: string; invitee_user_id: string; invited_by: string; status: string; expires_at: string | null; created_at: string }> }) : admin.from("invitations").select("id,group_id,invitee_user_id,invited_by,status,expires_at,created_at").eq("invitee_user_id", actor.user.id).eq("status", "pending"),
      admin.from("session_members").select("student_user_id,profiles!inner(full_name,email)").eq("session_id", sessionId).eq("status", "active"),
      admin.from("group_members").select("student_user_id").eq("session_id", sessionId),
    ]);
    const invitationById = new Map([...(ownInvitations ?? []), ...(incomingInvitations ?? [])].map((invitation) => [invitation.id, invitation]));
    const usedIds = new Set((allMemberships ?? []).map((row) => row.student_user_id));
    const eligibleStudents = (sessionRoster ?? []).filter((row) => !usedIds.has(row.student_user_id)).map((row) => ({ userId: row.student_user_id, profile: row.profiles }));
    return NextResponse.json({ data: { session, groups: groups ?? [], members: members ?? [], invitations: [...invitationById.values()], eligibleStudents } });
  } catch (error) { return apiErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requireRole(["student"], { request });
    const input = await parseJson(request, createGroupSchema);
    const admin = getSupabaseAdminClient();
    const { data, error } = await admin.rpc("create_student_group", {
      p_session_id: input.sessionId,
      p_name: input.name,
      p_student_user_id: actor.user.id,
    });
    if (error) {
      if (error.code === "23505") throw new ApiError(409, "conflict", "You already belong to a group in this portal.");
      if (error.code === "23514" || error.code === "42501") throw new ApiError(409, "conflict", error.message);
      if (error.code === "P0002") throw new ApiError(404, "not_found", "Portal not found.");
      throw error;
    }
    return NextResponse.json({ data: { id: data } }, { status: 201 });
  } catch (error) { return apiErrorResponse(error); }
}
