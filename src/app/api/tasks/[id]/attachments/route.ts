import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { audit } from "@/lib/audit";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { isAssignedSupervisor, isGroupMember, requireTaskSupervisor } from "@/lib/tasks/access";
import { attachTaskFilesSchema } from "@/lib/tasks/schemas";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireUser(request);
    const { id } = await params;
    const admin = getSupabaseAdminClient();
    const { data: task, error: taskError } = await admin.from("tasks").select("id,group_id").eq("id", id).maybeSingle();
    if (taskError) throw taskError;
    if (!task || (!await isGroupMember(task.group_id, actor.user.id) && !await isAssignedSupervisor(task.group_id, actor.user.id))) throw new ApiError(404, "not_found", "Task not found.");
    const { data, error } = await admin.from("task_attachments").select("upload_file_id,created_at").eq("task_id", id);
    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (error) { return apiErrorResponse(error); }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireUser(request);
    const { id } = await params;
    const { fileIds } = await parseJson(request, attachTaskFilesSchema);
    const { task, group } = await requireTaskSupervisor(id, actor.user.id);
    const admin = getSupabaseAdminClient();
    const { data: files, error: filesError } = await admin.from("upload_files").select("id,owner_id,purpose,scan_status").in("id", fileIds);
    if (filesError) throw filesError;
    if (files?.length !== fileIds.length || files.some((file) => file.owner_id !== actor.user.id || file.purpose !== "task_attachment" || file.scan_status === "pending_upload")) {
      throw new ApiError(400, "bad_request", "Every attachment must be uploaded by you through the task attachment pipeline.");
    }
    const { error } = await admin.from("task_attachments").insert(fileIds.map((upload_file_id) => ({ task_id: id, upload_file_id })));
    if (error) throw error;
    const { data: session, error: sessionError } = await admin.from("academic_sessions").select("department_id").eq("id", group.session_id).single();
    if (sessionError) throw sessionError;
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "task.attachments_added", recordType: "task", recordId: task.id, newValue: { fileIds } });
    return NextResponse.json({ data: { taskId: id, fileIds } }, { status: 201 });
  } catch (error) { return apiErrorResponse(error); }
}
