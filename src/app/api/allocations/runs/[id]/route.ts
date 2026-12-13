import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { audit } from "@/lib/audit";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type RouteContext = { params: Promise<{ id: string }> };

async function loadRun(id: string) {
  const admin = getSupabaseAdminClient();
  const { data: run, error } = await admin.from("allocation_runs").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!run) throw new ApiError(404, "not_found", "Allocation run not found.");
  const { data: session, error: sessionError } = await admin.from("academic_sessions").select("id,name,department_id").eq("id", run.session_id).single();
  if (sessionError) throw sessionError;
  return { admin, run, session };
}

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { id } = await params;
    const { admin, run, session } = await loadRun(id);
    if (!actor.roles.some((role) => role.role === "super_admin" || (role.role === "chairman" && role.departmentId === session.department_id))) throw new ApiError(403, "forbidden", "You cannot review this allocation run.");
    const { data: allocations, error } = await admin.from("allocations").select("id,group_id,teacher_user_id,reason,override_reason,groups!inner(name,state)").eq("run_id", id).order("created_at");
    if (error) throw error;
    const teacherIds = [...new Set((allocations ?? []).map((allocation) => allocation.teacher_user_id).filter((teacherId): teacherId is string => Boolean(teacherId)))];
    const { data: teachers, error: teacherError } = teacherIds.length ? await admin.from("profiles").select("user_id,full_name").in("user_id", teacherIds) : { data: [], error: null };
    if (teacherError) throw teacherError;
    const teacherNames = Object.fromEntries((teachers ?? []).map((teacher) => [teacher.user_id, teacher.full_name]));
    return NextResponse.json({ data: { run, session, allocations: (allocations ?? []).map((allocation) => ({ ...allocation, teacher_name: allocation.teacher_user_id ? teacherNames[allocation.teacher_user_id] ?? "Teacher" : null })) } });
  } catch (error) { return apiErrorResponse(error); }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { id } = await params;
    const { admin, run, session } = await loadRun(id);
    if (!actor.roles.some((role) => role.role === "super_admin" || (role.role === "chairman" && role.departmentId === session.department_id))) throw new ApiError(403, "forbidden", "You cannot discard this allocation run.");
    const { error } = await admin.rpc("discard_allocation_run", { p_run_id: id });
    if (error) throw mapAllocationError(error);
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "allocation.run_discarded", recordType: "allocation_run", recordId: id, oldValue: run.status, newValue: "discarded" });
    return NextResponse.json({ data: { runId: id, status: "discarded" } });
  } catch (error) { return apiErrorResponse(error); }
}

export function mapAllocationError(error: { code?: string; message: string }): Error {
  if (error.code === "P0002") return new ApiError(404, "not_found", error.message);
  if (error.code === "23514" || error.code === "40001") return new ApiError(409, "conflict", error.message);
  return new Error(error.message);
}
