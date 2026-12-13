import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { allocationOverrideSchema } from "@/lib/allocation/schemas";
import { mapAllocationError } from "@/lib/allocation/api-errors";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { id } = await params;
    const input = await parseJson(request, allocationOverrideSchema);
    const admin = getSupabaseAdminClient();
    const { data: run, error: runError } = await admin.from("allocation_runs").select("id,session_id,status").eq("id", id).maybeSingle();
    if (runError) throw runError;
    if (!run) throw new ApiError(404, "not_found", "Allocation run not found.");
    const { data: session, error: sessionError } = await admin.from("academic_sessions").select("department_id").eq("id", run.session_id).single();
    if (sessionError) throw sessionError;
    if (!actor.roles.some((role) => role.role === "super_admin" || (role.role === "chairman" && role.departmentId === session.department_id))) throw new ApiError(403, "forbidden", "You cannot override this allocation.");
    const { data: previous, error: previousError } = await admin.from("allocations").select("teacher_user_id").eq("run_id", id).eq("group_id", input.groupId).maybeSingle();
    if (previousError) throw previousError;
    if (!previous) throw new ApiError(404, "not_found", "Group allocation not found in this run.");
    const { error } = await admin.rpc("override_allocation", { p_run_id: id, p_group_id: input.groupId, p_teacher_user_id: input.teacherId, p_reason: input.reason });
    if (error) throw mapAllocationError(error);
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "allocation.overridden", recordType: "allocation", recordId: `${id}:${input.groupId}`, oldValue: { teacherId: previous.teacher_user_id }, newValue: { teacherId: input.teacherId }, reason: input.reason });
    if (run.status === "published") {
      const { data: members, error: memberError } = await admin.from("group_members").select("student_user_id").eq("group_id", input.groupId);
      if (memberError) throw memberError;
      await Promise.all((members ?? []).map((member) => notify({ departmentId: session.department_id, recipientId: member.student_user_id, event: "allocation.assignment_changed", data: { sessionId: run.session_id, runId: id, groupId: input.groupId, teacherId: input.teacherId, reason: input.reason } })));
      if (input.teacherId) await notify({ departmentId: session.department_id, recipientId: input.teacherId, event: "allocation.group_assigned", data: { sessionId: run.session_id, runId: id, groupId: input.groupId } });
    }
    return NextResponse.json({ data: { runId: id, groupId: input.groupId, teacherId: input.teacherId, reason: input.reason } });
  } catch (error) { return apiErrorResponse(error); }
}
