import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { preferencesSchema } from "@/lib/groups/schemas";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["student"], { request });
    const { id } = await params;
    const admin = getSupabaseAdminClient();
    const { data: group } = await admin.from("groups").select("id,session_id,state,preference_submitted_at").eq("id", id).maybeSingle();
    if (!group) throw new ApiError(404, "not_found", "Group not found.");
    const [{ data: membership }, { data: session }] = await Promise.all([
      admin.from("group_members").select("student_user_id").eq("group_id", id).eq("student_user_id", actor.user.id).maybeSingle(),
      admin.from("academic_sessions").select("department_id,minimum_preferences,preference_deadline,status,departments!inner(timezone)").eq("id", group.session_id).maybeSingle(),
    ]);
    if (!membership) throw new ApiError(403, "forbidden", "Only group members can read preferences.");
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    const [{ data: ranked }, { data: enrolled, error: teachersError }] = await Promise.all([
      admin.from("preferences").select("teacher_user_id,rank").eq("group_id", id).order("rank"),
      admin.from("teacher_sessions").select("teacher_user_id,capacity,available,teacher_profiles!inner(designation,profiles!inner(full_name,email),teacher_tags(tags(name)))").eq("session_id", group.session_id),
    ]);
    if (teachersError) throw teachersError;
    const teachers = (enrolled ?? []).map((row) => {
      const profile = row.teacher_profiles as unknown as { designation: string; profiles: { full_name: string; email: string }; teacher_tags: Array<{ tags: { name: string } | null }> };
      return { userId: row.teacher_user_id, fullName: profile.profiles.full_name, email: profile.profiles.email, designation: profile.designation, capacity: row.capacity, available: row.available, researchAreas: profile.teacher_tags.map((tag) => tag.tags?.name).filter((name): name is string => !!name) };
    });
    return NextResponse.json({ data: {
      group: { id: group.id, state: group.state, submittedAt: group.preference_submitted_at },
      session: { minimumPreferences: session.minimum_preferences, preferenceDeadline: session.preference_deadline, status: session.status, timezone: (session.departments as unknown as { timezone: string }).timezone },
      teachers,
      rankedTeacherIds: (ranked ?? []).map((row) => row.teacher_user_id),
    } });
  } catch (error) { return apiErrorResponse(error); }
}

export async function PUT(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["student"], { request });
    const { id } = await params;
    const input = await parseJson(request, preferencesSchema);
    const admin = getSupabaseAdminClient();
    const { data: group } = await admin.from("groups").select("id,session_id,state,preference_submitted_at").eq("id", id).maybeSingle();
    if (!group) throw new ApiError(404, "not_found", "Group not found.");
    const [{ data: membership }, { data: session }] = await Promise.all([
      admin.from("group_members").select("student_user_id").eq("group_id", id).eq("student_user_id", actor.user.id).maybeSingle(),
      admin.from("academic_sessions").select("department_id,preference_deadline").eq("id", group.session_id).maybeSingle(),
    ]);
    if (!membership) throw new ApiError(403, "forbidden", "Only group members can submit preferences.");
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    if (session.preference_deadline && Date.parse(session.preference_deadline) <= Date.now()) throw new ApiError(409, "conflict", "The preference deadline has passed.");
    const { data: oldPreferences } = await admin.from("preferences").select("teacher_user_id,rank").eq("group_id", id).order("rank");
    const { data: submittedAt, error } = await admin.rpc("submit_group_preferences", { p_group_id: id, p_teacher_user_ids: input.teacherUserIds });
    if (error) {
      if (error.code === "P0002") throw new ApiError(404, "not_found", "Group not found.");
      if (["22023", "23505", "23514"].includes(error.code ?? "")) throw new ApiError(409, "conflict", error.message);
      throw error;
    }
    const { data: members } = await admin.from("group_members").select("student_user_id").eq("group_id", id);
    const event = oldPreferences?.length ? "group.preferences_changed" : "group.preferences_submitted";
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: event, recordType: "group", recordId: id, oldValue: oldPreferences, newValue: { teacherUserIds: input.teacherUserIds, submittedAt } });
    await Promise.all((members ?? []).map((member) => notify({ departmentId: session.department_id, recipientId: member.student_user_id, event, data: { groupId: id, submittedAt } })));
    return NextResponse.json({ data: { groupId: id, state: "active", submittedAt, teacherUserIds: input.teacherUserIds } });
  } catch (error) { return apiErrorResponse(error); }
}
