import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { evaluatorAssignmentsSchema } from "@/lib/evaluations/schemas";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Context = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { id: sessionId } = await params;
    const input = await parseJson(request, evaluatorAssignmentsSchema);
    const admin = getSupabaseAdminClient();
    const { data: session, error: sessionError } = await admin.from("academic_sessions")
      .select("id,department_id,status").eq("id", sessionId).maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    if (!actor.roles.some((role) => role.role === "super_admin" || (role.role === "chairman" && role.departmentId === session.department_id))) {
      throw new ApiError(403, "forbidden", "You cannot manage this portal.");
    }
    if (session.status === "setup" || session.status === "data_deleted") throw new ApiError(409, "conflict", "Evaluator appointments require an active thesis portal.");

    const { error } = await admin.rpc("replace_evaluator_assignments", {
      p_session_id: sessionId,
      p_actor_id: actor.user.id,
      p_assignments: input.assignments,
    });
    if (error) {
      if (error.code === "42501") throw new ApiError(403, "forbidden", "You cannot appoint these evaluators.");
      if (error.code === "23514" || error.code === "22023") throw new ApiError(409, "conflict", error.message);
      if (error.code === "P0002") throw new ApiError(404, "not_found", "Portal or group not found.");
      throw error;
    }
    const groupIds = [...new Set(input.assignments.map((assignment) => assignment.groupId))];
    const { data, error: listError } = await admin.from("evaluator_assignments")
      .select("id,group_id,criterion,evaluator_user_id,created_at")
      .eq("session_id", sessionId).in("group_id", groupIds).order("criterion");
    if (listError) throw listError;
    return NextResponse.json({ data: data ?? [] });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
