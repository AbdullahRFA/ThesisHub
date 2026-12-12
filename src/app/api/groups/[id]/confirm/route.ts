import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/lib/notifications";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["student"], { request });
    const { id } = await params;
    const admin = getSupabaseAdminClient();
    const { data: group } = await admin.from("groups").select("id,session_id,state").eq("id", id).maybeSingle();
    if (!group) throw new ApiError(404, "not_found", "Group not found.");
    const [{ data: membership }, { data: session }] = await Promise.all([
      admin.from("group_members").select("student_user_id").eq("group_id", id).eq("student_user_id", actor.user.id).maybeSingle(),
      admin.from("academic_sessions").select("department_id,status,group_deadline").eq("id", group.session_id).maybeSingle(),
    ]);
    if (!membership) throw new ApiError(403, "forbidden", "Only group members can confirm the group.");
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    const { data: pending } = await admin.from("invitations").select("id,invitee_user_id").eq("group_id", id).eq("status", "pending");
    const { error: confirmError } = await admin.rpc("confirm_student_group", { p_group_id: id, p_student_user_id: actor.user.id });
    if (confirmError) {
      if (confirmError.code === "42501") throw new ApiError(403, "forbidden", "Only group members can confirm the group.");
      if (confirmError.code === "P0002") throw new ApiError(404, "not_found", "Group not found.");
      if (confirmError.code === "23514") throw new ApiError(409, "conflict", confirmError.message);
      throw confirmError;
    }
    const confirmedAt = new Date().toISOString();
    if (pending?.length) {
      await Promise.all(pending.map((invite) => notify({ departmentId: session.department_id, recipientId: invite.invitee_user_id, event: "group.invitation_cancelled", data: { groupId: id } })));
    }
    const { data: members } = await admin.from("group_members").select("student_user_id").eq("group_id", id);
    await Promise.all((members ?? []).filter((member) => member.student_user_id !== actor.user.id).map((member) => notify({ departmentId: session.department_id, recipientId: member.student_user_id, event: "group.membership_confirmed", data: { groupId: id } })));
    return NextResponse.json({ data: { id, state: "pending", confirmedAt } });
  } catch (error) { return apiErrorResponse(error); }
}
