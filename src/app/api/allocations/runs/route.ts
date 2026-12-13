import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { audit } from "@/lib/audit";
import { loadAllocationSnapshot } from "@/lib/allocation/snapshot";
import { previewAllocation } from "@/lib/allocation/preview";
import { createAllocationRunSchema } from "@/lib/allocation/schemas";
import { notify } from "@/lib/notifications";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const sessionId = new URL(request.url).searchParams.get("sessionId");
    if (!sessionId) throw new ApiError(400, "bad_request", "sessionId is required.");
    const admin = getSupabaseAdminClient();
    const { data: session, error: sessionError } = await admin.from("academic_sessions").select("department_id").eq("id", sessionId).maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    if (!actor.roles.some((role) => role.role === "super_admin" || (role.role === "chairman" && role.departmentId === session.department_id))) throw new ApiError(403, "forbidden", "You cannot review allocation runs for this portal.");
    const { data: runs, error } = await admin.from("allocation_runs").select("id,status,started_at,completed_at,published_at,failure").eq("session_id", sessionId).order("started_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ data: runs ?? [] });
  } catch (error) { return apiErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { sessionId } = await parseJson(request, createAllocationRunSchema);
    const admin = getSupabaseAdminClient();
    const snapshot = await loadAllocationSnapshot(admin, sessionId);
    if (!actor.roles.some((role) => role.role === "super_admin" || (role.role === "chairman" && role.departmentId === snapshot.departmentId))) {
      throw new ApiError(403, "forbidden", "You cannot run allocation for this portal.");
    }
    const preview = previewAllocation(snapshot.input);
    const frozenInput = { rankingMethod: snapshot.rankingMethod, input: snapshot.input };

    if (preview.result.status === "blocked_unverified_cgpa") {
      const { data: failedRunId, error } = await admin.rpc("record_allocation_failure", {
        p_session_id: sessionId, p_run_by: actor.user.id, p_input_snapshot: frozenInput,
        p_failure: `Unverified CGPA for: ${preview.blockingNames.join(", ")}`,
      });
      if (error) throw error;
      await audit({ departmentId: snapshot.departmentId, actorId: actor.user.id, action: "allocation.run_failed", recordType: "allocation_run", recordId: failedRunId, newValue: { status: "failed", blockingNames: preview.blockingNames } });
      await notifyChairmen(admin, snapshot.departmentId, "allocation.run_failed", { sessionId, runId: failedRunId, blockingNames: preview.blockingNames });
      throw new ApiError(409, "conflict", "Verify CGPA for every eligible group member before running allocation.", { blockingNames: preview.blockingNames });
    }

    const { data: chairs, error: chairError } = await admin.from("user_roles").select("user_id").eq("department_id", snapshot.departmentId).eq("role", "chairman");
    if (chairError) throw chairError;
    if (preview.shortage > 0) {
      await Promise.all((chairs ?? []).map((chair) => notify({ departmentId: snapshot.departmentId, recipientId: chair.user_id, event: "allocation.capacity_shortage", data: { sessionId, eligibleGroups: preview.groupCount, availableCapacity: preview.availableCapacity, shortage: preview.shortage } })));
    }

    const { data: runId, error: createError } = await admin.rpc("create_allocation_draft", {
      p_session_id: sessionId,
      p_run_by: actor.user.id,
      p_input_snapshot: frozenInput,
      p_allocations: preview.result.allocations,
    });
    if (createError) {
      const { data: failedRunId, error: failureRecordError } = await admin.rpc("record_allocation_failure", { p_session_id: sessionId, p_run_by: actor.user.id, p_input_snapshot: frozenInput, p_failure: createError.message });
      if (failureRecordError) throw failureRecordError;
      await audit({ departmentId: snapshot.departmentId, actorId: actor.user.id, action: "allocation.run_failed", recordType: "allocation_run", recordId: failedRunId, newValue: { status: "failed", error: createError.message } });
      await notifyChairmen(admin, snapshot.departmentId, "allocation.run_failed", { sessionId, runId: failedRunId, message: createError.message });
      if (createError.code === "40001" || createError.code === "23514" || createError.code === "23505") throw new ApiError(409, "conflict", createError.message);
      throw createError;
    }

    await audit({ departmentId: snapshot.departmentId, actorId: actor.user.id, action: "allocation.run_completed", recordType: "allocation_run", recordId: runId, newValue: { status: "draft", groupCount: preview.groupCount, shortage: preview.shortage } });
    await notifyChairmen(admin, snapshot.departmentId, "allocation.run_completed", { sessionId, runId, groupCount: preview.groupCount });
    const unallocated = preview.result.allocations.filter((item) => item.teacherId === null);
    if (unallocated.length) await notifyChairmen(admin, snapshot.departmentId, "allocation.unallocated_groups", { sessionId, runId, groupIds: unallocated.map((item) => item.groupId), groupNames: unallocated.map((item) => snapshot.groupNames[item.groupId]) });
    return NextResponse.json({ data: { runId, status: "draft", eligibleGroupCount: preview.groupCount, availableCapacity: preview.availableCapacity, shortage: preview.shortage, blockingNames: [] } }, { status: 201 });
  } catch (error) { return apiErrorResponse(error); }
}

async function notifyChairmen(admin: ReturnType<typeof getSupabaseAdminClient>, departmentId: string, event: string, data: Record<string, unknown>) {
  const { data: chairs, error } = await admin.from("user_roles").select("user_id").eq("department_id", departmentId).eq("role", "chairman");
  if (error) throw error;
  await Promise.all((chairs ?? []).map((chair) => notify({ departmentId, recipientId: chair.user_id, event, data })));
}
