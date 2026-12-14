import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { portalCreateSchema } from "@/lib/portals/schemas";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    const actor = await requireRole(["student", "teacher", "chairman", "super_admin"], { request });
    const admin = getSupabaseAdminClient();
    const chair = actor.roles.find((r) => r.role === "chairman" || r.role === "super_admin");
    if (chair?.role === "super_admin") {
      const departmentId = new URL(request.url).searchParams.get("departmentId");
      if (!departmentId) throw new ApiError(400, "bad_request", "departmentId is required.");
      const { data, error } = await admin.from("academic_sessions").select("*").eq("department_id", departmentId).order("created_at", { ascending: false });
      if (error) throw error;
      return NextResponse.json({ data });
    }
    if (chair?.role === "chairman") {
      const { data, error } = await admin.from("academic_sessions").select("*").eq("department_id", chair.departmentId!).order("created_at", { ascending: false });
      if (error) throw error;
      return NextResponse.json({ data });
    }
    const { data: memberships, error } = await admin.from("session_members").select("session_id").eq("student_user_id", actor.user.id).eq("status", "active");
    if (error) throw error;
    const { data: enrollments, error: teacherError } = await admin.from("teacher_sessions").select("session_id").eq("teacher_user_id", actor.user.id);
    if (teacherError) throw teacherError;
    const ids = [...(memberships ?? []), ...(enrollments ?? [])].map((row) => row.session_id);
    if (!ids.length) return NextResponse.json({ data: [] });
    const { data, error: sessionError } = await admin.from("academic_sessions").select("*").in("id", ids).order("created_at", { ascending: false });
    if (sessionError) throw sessionError;
    return NextResponse.json({ data });
  } catch (error) { return apiErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const input = await parseJson(request, portalCreateSchema);
    if (!actor.roles.some((r) => (r.role === "chairman" || r.role === "super_admin") && (r.role === "super_admin" || r.departmentId === input.departmentId))) throw new ApiError(403, "forbidden", "You cannot manage portals for this department.");
    const admin = getSupabaseAdminClient();
    const { data, error } = await admin.from("academic_sessions").insert({ department_id: input.departmentId, batch: input.batch, name: input.name, group_size_limit: input.groupSizeLimit, minimum_preferences: input.minimumPreferences, ranking_method: input.rankingMethod, default_capacity: input.defaultCapacity, marking_mode: input.markingMode, rubric: input.rubric, evaluator_modes: input.evaluatorModes, group_deadline: input.groupDeadline, preference_deadline: input.preferenceDeadline, retention_date: input.retentionDate, status: "setup", created_by: actor.user.id }).select("*").single();
    if (error?.code === "23505") {
      throw new ApiError(409, "conflict", "A portal already exists for this department and batch. Portal names do not determine uniqueness.");
    }
    if (error?.code === "23514") {
      throw new ApiError(400, "bad_request", "One or more portal settings are invalid. Check the values and try again.");
    }
    if (error) throw error;
    await audit({ departmentId: input.departmentId, actorId: actor.user.id, action: "portal.created", recordType: "academic_session", recordId: data.id, newValue: input });
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) { return apiErrorResponse(error); }
}
