import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { publishEvaluationsSchema } from "@/lib/evaluations/schemas";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const input = await parseJson(request, publishEvaluationsSchema);
    const admin = getSupabaseAdminClient();
    const { data: group, error: groupError } = await admin.from("groups").select("id,session_id").eq("id", input.groupId).maybeSingle();
    if (groupError) throw groupError;
    if (!group) throw new ApiError(404, "not_found", "Group not found.");
    const { data: session, error: sessionError } = await admin.from("academic_sessions").select("department_id").eq("id", group.session_id).single();
    if (sessionError) throw sessionError;
    if (!actor.roles.some((role) => role.role === "super_admin" || (role.role === "chairman" && role.departmentId === session.department_id))) {
      throw new ApiError(403, "forbidden", "You cannot publish marks for this portal.");
    }
    const { data, error } = await admin.rpc("publish_group_evaluations", {
      p_session_id: group.session_id,
      p_group_id: group.id,
      p_actor_id: actor.user.id,
    });
    if (error) {
      if (error.code === "42501") throw new ApiError(403, "forbidden", "You cannot publish marks for this portal.");
      if (error.code === "P0002") throw new ApiError(404, "not_found", "Group not found.");
      if (error.code === "23514") throw new ApiError(409, "conflict", error.message);
      throw error;
    }
    return NextResponse.json({ data: data ?? [] });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
