import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { teacherEnrolmentSchema } from "@/lib/portals/schemas";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { id } = await params;
    const admin = getSupabaseAdminClient();
    const { data: session, error } = await admin.from("academic_sessions").select("department_id").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    if (!actor.roles.some((r) => (r.role === "chairman" || r.role === "super_admin") && (r.role === "super_admin" || r.departmentId === session.department_id))) throw new ApiError(403, "forbidden", "You cannot manage this portal.");
    const { data, error: listError } = await admin.from("teacher_sessions").select("session_id,teacher_user_id,capacity,available,profiles!teacher_sessions_teacher_user_id_fkey(full_name,email),teacher_profiles!inner(designation)").eq("session_id", id).order("created_at");
    if (listError) throw listError;
    return NextResponse.json({ data });
  } catch (error) { return apiErrorResponse(error); }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { id } = await params;
    const input = await parseJson(request, teacherEnrolmentSchema);
    const admin = getSupabaseAdminClient();
    const { data: session, error } = await admin.from("academic_sessions").select("department_id,default_capacity").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    if (!actor.roles.some((r) => (r.role === "chairman" || r.role === "super_admin") && (r.role === "super_admin" || r.departmentId === session.department_id))) throw new ApiError(403, "forbidden", "You cannot manage this portal.");
    const { data: teacher, error: teacherError } = await admin.from("teacher_profiles").select("user_id").eq("user_id", input.teacherUserId).eq("department_id", session.department_id).maybeSingle();
    if (teacherError) throw teacherError;
    if (!teacher) throw new ApiError(400, "bad_request", "Choose a teacher in this department.");
    const { data, error: insertError } = await admin.from("teacher_sessions").upsert({ session_id: id, teacher_user_id: input.teacherUserId, capacity: input.capacity ?? session.default_capacity, available: input.available, enrolled_by: actor.user.id }, { onConflict: "session_id,teacher_user_id" }).select("*").single();
    if (insertError) throw insertError;
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "portal.teacher_enrolled", recordType: "teacher_session", recordId: `${id}:${input.teacherUserId}`, newValue: data });
    await notify({ departmentId: session.department_id, recipientId: input.teacherUserId, event: "portal.teacher_enrolled", data: { sessionId: id } });
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) { return apiErrorResponse(error); }
}
