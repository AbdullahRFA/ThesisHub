import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { createInvitationSchema } from "@/lib/groups/schemas";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["student"], { request });
    const { id } = await params;
    const input = await parseJson(request, createInvitationSchema);
    const admin = getSupabaseAdminClient();
    const { data: group } = await admin.from("groups").select("id,session_id,state").eq("id", id).maybeSingle();
    if (!group) throw new ApiError(404, "not_found", "Group not found.");
    const [{ data: membership }, { data: session }] = await Promise.all([
      admin.from("group_members").select("student_user_id").eq("group_id", id).eq("student_user_id", actor.user.id).maybeSingle(),
      admin.from("academic_sessions").select("department_id,group_size_limit,group_deadline,preference_deadline,status").eq("id", group.session_id).maybeSingle(),
    ]);
    if (!membership) throw new ApiError(403, "forbidden", "Only group members can invite students.");
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    if (session.group_size_limit === 1) throw new ApiError(409, "conflict", "Invitations are disabled for individual theses.");
    if (group.state !== "draft" || session.status !== "open" || (session.group_deadline && Date.parse(session.group_deadline) <= Date.now()) || (session.preference_deadline && Date.parse(session.preference_deadline) <= Date.now())) throw new ApiError(409, "conflict", "Group formation is closed.");
    if (input.inviteeUserId === actor.user.id) throw new ApiError(400, "bad_request", "You cannot invite yourself.");
    const { data, error } = await admin.from("invitations").insert({ group_id: id, invitee_user_id: input.inviteeUserId, invited_by: actor.user.id }).select("id,group_id,invitee_user_id,status,expires_at,created_at").single();
    if (error) {
      if (error.code === "23505") throw new ApiError(409, "conflict", "A pending invitation already exists for this student.");
      if (error.code === "23514" || error.code === "42501") throw new ApiError(409, "conflict", error.message);
      throw error;
    }
    await notify({ departmentId: session.department_id, recipientId: input.inviteeUserId, event: "group.invitation_received", data: { groupId: id, invitationId: data.id }, email: "important" });
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "group.invitation_created", recordType: "invitation", recordId: data.id, newValue: data });
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) { return apiErrorResponse(error); }
}
