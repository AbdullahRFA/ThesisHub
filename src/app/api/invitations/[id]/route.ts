import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { invitationDecisionSchema } from "@/lib/groups/schemas";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["student"], { request });
    const { id } = await params;
    const { action } = await parseJson(request, invitationDecisionSchema);
    const admin = getSupabaseAdminClient();
    const { data: invitation } = await admin.from("invitations").select("id,group_id,invitee_user_id,invited_by,status,expires_at,groups!inner(session_id,created_by,state,academic_sessions!inner(department_id,status,group_deadline))").eq("id", id).maybeSingle();
    if (!invitation) throw new ApiError(404, "not_found", "Invitation not found.");
    if (invitation.status !== "pending") throw new ApiError(409, "conflict", "This invitation is no longer pending.");
    const group = invitation.groups as unknown as { session_id: string; created_by: string; state: string; academic_sessions: { department_id: string; status: string; group_deadline: string | null } };
    const session = group.academic_sessions;
    if (invitation.expires_at && Date.parse(invitation.expires_at) <= Date.now()) {
      await admin.from("invitations").update({ status: "expired", responded_at: new Date().toISOString() }).eq("id", id).eq("status", "pending");
      throw new ApiError(409, "conflict", "This invitation has expired.");
    }

    if (action === "accept") {
      if (invitation.invitee_user_id !== actor.user.id) throw new ApiError(403, "forbidden", "Only the invitee can accept this invitation.");
      const { data: groupId, error } = await admin.rpc("accept_group_invitation", { p_invitation_id: id, p_student_user_id: actor.user.id });
      if (error) {
        if (error.code === "23505") throw new ApiError(409, "conflict", "You already belong to another group in this portal.");
        if (error.code === "23514") throw new ApiError(409, "conflict", "The group is full or is no longer accepting members.");
        throw error;
      }
      if (!groupId) throw new ApiError(409, "conflict", "This invitation has expired.");
      await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "group.invitation_accepted", recordType: "invitation", recordId: id, oldValue: "pending", newValue: "accepted" });
      const { data: members } = await admin.from("group_members").select("student_user_id").eq("group_id", groupId).neq("student_user_id", actor.user.id);
      await Promise.all((members ?? []).map((member) => notify({ departmentId: session.department_id, recipientId: member.student_user_id, event: "group.member_joined", data: { groupId } })));
      return NextResponse.json({ data: { id, status: "accepted", groupId } });
    }

    if (action === "reject") {
      if (invitation.invitee_user_id !== actor.user.id) throw new ApiError(403, "forbidden", "Only the invitee can reject this invitation.");
    } else if (group.created_by !== actor.user.id) {
      throw new ApiError(403, "forbidden", "Only the group creator can cancel this invitation.");
    }

    const status = action === "reject" ? "rejected" : "cancelled";
    const { data, error } = await admin.from("invitations").update({ status, responded_at: new Date().toISOString() }).eq("id", id).eq("status", "pending").select("id,status").maybeSingle();
    if (error) throw error;
    if (!data) throw new ApiError(409, "conflict", "This invitation has already been handled.");
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: `group.invitation_${status}`, recordType: "invitation", recordId: id, oldValue: "pending", newValue: status });
    await notify({ departmentId: session.department_id, recipientId: action === "cancel" ? invitation.invitee_user_id : invitation.invited_by, event: `group.invitation_${status}`, data: { groupId: invitation.group_id, invitationId: id } });
    return NextResponse.json({ data });
  } catch (error) { return apiErrorResponse(error); }
}
