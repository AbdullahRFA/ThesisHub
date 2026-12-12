import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { updateGroupSchema } from "@/lib/groups/schemas";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/lib/notifications";

type Context = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["student"], { request });
    const { id } = await params;
    const input = await parseJson(request, updateGroupSchema);
    const admin = getSupabaseAdminClient();
    const { data: group } = await admin.from("groups").select("id,session_id,state").eq("id", id).maybeSingle();
    if (!group) throw new ApiError(404, "not_found", "Group not found.");
    const [{ data: membership }, { data: session }] = await Promise.all([
      admin.from("group_members").select("student_user_id").eq("group_id", id).eq("student_user_id", actor.user.id).maybeSingle(),
      admin.from("academic_sessions").select("group_deadline,status").eq("id", group.session_id).maybeSingle(),
    ]);
    if (!membership) throw new ApiError(403, "forbidden", "Only group members can edit the group.");
    if (group.state !== "draft" || session?.status !== "open" || (session.group_deadline && Date.parse(session.group_deadline) <= Date.now())) throw new ApiError(409, "conflict", "This group can no longer be edited.");
    const { data, error } = await admin.from("groups").update({ name: input.name, updated_at: new Date().toISOString() }).eq("id", id).eq("state", "draft").select("id,name,state").maybeSingle();
    if (error) throw error;
    if (!data) throw new ApiError(409, "conflict", "This group changed while it was being edited.");
    return NextResponse.json({ data });
  } catch (error) { return apiErrorResponse(error); }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["student"], { request });
    const { id } = await params;
    const admin = getSupabaseAdminClient();
    const { data: group } = await admin.from("groups").select("id,session_id,created_by,state").eq("id", id).maybeSingle();
    if (!group) throw new ApiError(404, "not_found", "Group not found.");
    if (group.created_by !== actor.user.id) throw new ApiError(403, "forbidden", "Only the group creator can delete it.");
    if (group.state !== "draft") throw new ApiError(409, "conflict", "Only a draft group can be deleted.");
    const [{ data: session }, { data: pending }] = await Promise.all([
      admin.from("academic_sessions").select("department_id,group_deadline,status").eq("id", group.session_id).maybeSingle(),
      admin.from("invitations").select("invitee_user_id").eq("group_id", id).eq("status", "pending"),
    ]);
    if (session?.status !== "open" || (session.group_deadline && Date.parse(session.group_deadline) <= Date.now())) throw new ApiError(409, "conflict", "Group formation is closed.");
    const { data: deleted, error } = await admin.from("groups").delete().eq("id", id).eq("state", "draft").select("id").maybeSingle();
    if (error) throw error;
    if (!deleted) throw new ApiError(409, "conflict", "This group changed while it was being deleted.");
    await Promise.all((pending ?? []).map((invitation) => notify({ departmentId: session.department_id, recipientId: invitation.invitee_user_id, event: "group.invitation_cancelled", data: { groupId: id } })));
    return NextResponse.json({ data: { deleted: true } });
  } catch (error) { return apiErrorResponse(error); }
}
