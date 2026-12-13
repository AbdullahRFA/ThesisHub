import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { mapAllocationError } from "@/lib/allocation/api-errors";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { id } = await params;
    const admin = getSupabaseAdminClient();
    const { data: run, error: runError } = await admin.from("allocation_runs").select("id,session_id,status").eq("id", id).maybeSingle();
    if (runError) throw runError;
    if (!run) throw new ApiError(404, "not_found", "Allocation run not found.");
    const { data: session, error: sessionError } = await admin.from("academic_sessions").select("department_id").eq("id", run.session_id).single();
    if (sessionError) throw sessionError;
    if (!actor.roles.some((role) => role.role === "super_admin" || (role.role === "chairman" && role.departmentId === session.department_id))) throw new ApiError(403, "forbidden", "You cannot publish this allocation.");
    const { error } = await admin.rpc("publish_allocation_run", { p_run_id: id });
    if (error) {
      await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "allocation.publish_failed", recordType: "allocation_run", recordId: id, oldValue: "draft", newValue: "draft", reason: error.message });
      const { data: chairs, error: chairError } = await admin.from("user_roles").select("user_id").eq("department_id", session.department_id).eq("role", "chairman");
      if (chairError) throw chairError;
      await Promise.all((chairs ?? []).map((chair) => notify({ departmentId: session.department_id, recipientId: chair.user_id, event: "allocation.run_failed", data: { sessionId: run.session_id, runId: id, message: error.message } })));
      throw mapAllocationError(error);
    }
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "allocation.published", recordType: "allocation_run", recordId: id, oldValue: "draft", newValue: "published" });

    const { data: allocations, error: allocationError } = await admin.from("allocations").select("group_id,teacher_user_id").eq("run_id", id);
    if (allocationError) throw allocationError;
    for (const allocation of allocations ?? []) {
      if (!allocation.teacher_user_id) continue;
      const { data: members, error: memberError } = await admin.from("group_members").select("student_user_id").eq("group_id", allocation.group_id);
      if (memberError) throw memberError;
      await Promise.all([
        ...(members ?? []).map((member) => notify({ departmentId: session.department_id, recipientId: member.student_user_id, event: "allocation.supervisor_assigned", data: { sessionId: run.session_id, runId: id, groupId: allocation.group_id, teacherId: allocation.teacher_user_id } })),
        notify({ departmentId: session.department_id, recipientId: allocation.teacher_user_id, event: "allocation.group_assigned", data: { sessionId: run.session_id, runId: id, groupId: allocation.group_id } }),
      ]);
    }
    const { data: chairs, error: chairError } = await admin.from("user_roles").select("user_id").eq("department_id", session.department_id).eq("role", "chairman");
    if (chairError) throw chairError;
    await Promise.all((chairs ?? []).map((chair) => notify({ departmentId: session.department_id, recipientId: chair.user_id, event: "allocation.published", data: { sessionId: run.session_id, runId: id } })));
    return NextResponse.json({ data: { runId: id, status: "published" } });
  } catch (error) { return apiErrorResponse(error); }
}
