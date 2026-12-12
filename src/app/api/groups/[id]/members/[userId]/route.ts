import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { chairmanMembershipSchema } from "@/lib/groups/schemas";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Context = { params: Promise<{ id: string; userId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { id, userId } = await params;
    const input = await parseJson(request, chairmanMembershipSchema);
    const admin = getSupabaseAdminClient();
    const { data: group } = await admin.from("groups").select("id,session_id").eq("id", id).maybeSingle();
    if (!group) throw new ApiError(404, "not_found", "Group not found.");
    const [{ data: session }, { data: oldMembership }] = await Promise.all([
      admin.from("academic_sessions").select("department_id").eq("id", group.session_id).maybeSingle(),
      admin.from("group_members").select("student_user_id").eq("group_id", id).eq("student_user_id", userId).maybeSingle(),
    ]);
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    if (!actor.roles.some((role) => role.role === "super_admin" || (role.role === "chairman" && role.departmentId === session.department_id))) throw new ApiError(403, "forbidden", "You cannot manage this portal's groups.");
    if ((input.action === "add" && oldMembership) || (input.action === "remove" && !oldMembership)) throw new ApiError(409, "conflict", input.action === "add" ? "This student is already in the group." : "This student is not in the group.");
    const { error } = await admin.rpc("chairman_change_group_member", { p_group_id: id, p_student_user_id: userId, p_action: input.action });
    if (error) {
      if (error.code === "23505") throw new ApiError(409, "conflict", "The student already belongs to another group in this portal.");
      if (error.code === "23514") throw new ApiError(409, "conflict", "The group is full or the student is not an active portal member.");
      if (error.code === "P0002") throw new ApiError(404, "not_found", error.message);
      throw error;
    }
    const action = input.action === "add" ? "group.member_added_by_chairman" : "group.member_removed_by_chairman";
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action, recordType: "group_member", recordId: `${id}:${userId}`, oldValue: oldMembership ? { studentUserId: userId } : null, newValue: input.action === "add" ? { studentUserId: userId } : null, reason: input.reason });
    const { data: members } = await admin.from("group_members").select("student_user_id").eq("group_id", id);
    const recipients = new Set([userId, ...(members ?? []).map((member) => member.student_user_id)]);
    await Promise.all([...recipients].map((recipientId) => notify({ departmentId: session.department_id, recipientId, event: action, data: { groupId: id, reason: input.reason } })));
    return NextResponse.json({ data: { groupId: id, studentUserId: userId, action: input.action } });
  } catch (error) { return apiErrorResponse(error); }
}
