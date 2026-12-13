import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { audit } from "@/lib/audit";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSupervisor } from "@/lib/tasks/access";
import { thesisStageLabels } from "@/lib/tasks/schemas";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireUser(request);
    const { id } = await params;
    const group = await requireSupervisor(id, actor.user.id);
    const admin = getSupabaseAdminClient();
    const previousStage = group.current_stage ?? "proposal";
    const { data: stage, error } = await admin.rpc("advance_group_stage", { p_group_id: id, p_actor_id: actor.user.id });
    if (error) {
      if (["23514", "42501", "P0002"].includes(error.code)) throw new ApiError(error.code === "42501" ? 403 : error.code === "P0002" ? 404 : 409, error.code === "42501" ? "forbidden" : error.code === "P0002" ? "not_found" : "conflict", error.message);
      throw error;
    }
    const { data: session, error: sessionError } = await admin.from("academic_sessions").select("department_id").eq("id", group.session_id).single();
    if (sessionError) throw sessionError;
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "group.stage_advanced", recordType: "group", recordId: id, oldValue: { stage: previousStage }, newValue: { stage } });
    return NextResponse.json({ data: { groupId: id, currentStage: stage, label: thesisStageLabels[stage as keyof typeof thesisStageLabels] } });
  } catch (error) { return apiErrorResponse(error); }
}
