import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/lib/notifications";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["student"], { request });
    const { id } = await params;
    const admin = getSupabaseAdminClient();
    const { data: group } = await admin.from("groups").select("id,session_id,state").eq("id", id).maybeSingle();
    if (!group) throw new ApiError(404, "not_found", "Group not found.");
    const [{ data: session }, { data: membership }] = await Promise.all([
      admin.from("academic_sessions").select("department_id,preference_deadline").eq("id", group.session_id).maybeSingle(),
      admin.from("group_members").select("student_user_id").eq("group_id", id).eq("student_user_id", actor.user.id).maybeSingle(),
    ]);
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    if (!membership) throw new ApiError(403, "forbidden", "You are not a member of this group.");
    const { error } = await admin.rpc("leave_student_group", { p_group_id: id, p_student_user_id: actor.user.id });
    if (error) {
      if (error.code === "42501") throw new ApiError(403, "forbidden", "You are not a member of this group.");
      if (error.code === "P0002") throw new ApiError(404, "not_found", "Group not found.");
      if (error.code === "23514") throw new ApiError(409, "conflict", error.message);
      throw error;
    }
    const { data: remaining } = await admin.from("group_members").select("student_user_id").eq("group_id", id);
    await Promise.all((remaining ?? []).map((member) => notify({ departmentId: session.department_id, recipientId: member.student_user_id, event: "group.member_left", data: { groupId: id, studentId: actor.user.id } })));
    return NextResponse.json({ data: { left: true } });
  } catch (error) { return apiErrorResponse(error); }
}
