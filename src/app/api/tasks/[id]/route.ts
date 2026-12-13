import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { audit } from "@/lib/audit";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireTaskSupervisor } from "@/lib/tasks/access";
import { cancelTaskSchema, updateTaskSchema } from "@/lib/tasks/schemas";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireUser(request);
    const { id } = await params;
    const input = await parseJson(request, updateTaskSchema);
    const { task, group } = await requireTaskSupervisor(id, actor.user.id);
    const admin = getSupabaseAdminClient();
    const { data: oldTask, error: oldError } = await admin.from("tasks").select("*").eq("id", id).single();
    if (oldError) throw oldError;
    if (oldTask.status === "cancelled") throw new ApiError(409, "conflict", "Cancelled tasks cannot be edited.");
    const { data: peers, error: peerError } = await admin.from("tasks").select("id,weight,status").eq("group_id", task.group_id).neq("status", "cancelled").neq("id", id);
    if (peerError) throw peerError;
    const total = (peers ?? []).reduce((sum, item) => sum + Number(item.weight), input.weight);
    if (total > 100) throw new ApiError(409, "conflict", "Active task weights cannot exceed 100%.");
    const { data: updated, error } = await admin.from("tasks").update({ ...input, updated_at: new Date().toISOString() }).eq("id", id).select("*").single();
    if (error) throw error;
    const { data: session, error: sessionError } = await admin.from("academic_sessions").select("department_id").eq("id", group.session_id).single();
    if (sessionError) throw sessionError;
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "task.updated", recordType: "task", recordId: id, oldValue: oldTask, newValue: updated });
    return NextResponse.json({ data: updated });
  } catch (error) { return apiErrorResponse(error); }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireUser(request);
    const { id } = await params;
    const { task, group } = await requireTaskSupervisor(id, actor.user.id);
    const admin = getSupabaseAdminClient();
    const { data: oldTask, error: oldError } = await admin.from("tasks").select("*").eq("id", id).single();
    if (oldError) throw oldError;
    if (oldTask.status === "cancelled") throw new ApiError(409, "conflict", "Task is already cancelled.");
    const { data: session, error: sessionError } = await admin.from("academic_sessions").select("department_id").eq("id", group.session_id).single();
    if (sessionError) throw sessionError;
    if (oldTask.has_submissions) {
      const { reason } = await parseJson(request, cancelTaskSchema);
      const { data: cancelled, error } = await admin.from("tasks").update({ status: "cancelled", cancel_reason: reason, updated_at: new Date().toISOString() }).eq("id", id).select("*").single();
      if (error) throw error;
      await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "task.cancelled", recordType: "task", recordId: id, oldValue: oldTask, newValue: cancelled, reason });
      return NextResponse.json({ data: cancelled });
    }
    const { error } = await admin.from("tasks").delete().eq("id", id);
    if (error) throw error;
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "task.deleted", recordType: "task", recordId: id, oldValue: oldTask });
    return NextResponse.json({ data: { id, deleted: true } });
  } catch (error) { return apiErrorResponse(error); }
}
