import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { isFileDownloadable } from "@/lib/files/validation";
import { PRIVATE_BUCKET } from "@/lib/files/pipeline";
import { isAssignedSupervisor, isGroupMember } from "@/lib/tasks/access";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireUser(request);
    const { id } = await params;
    const admin = getSupabaseAdminClient();
    const { data: file, error } = await admin.from("upload_files").select("owner_id, department_id, object_path, scan_status, purpose").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!file || !isFileDownloadable(file.scan_status)) throw new ApiError(404, "not_found", "The file is not available.");
    let allowed = file.purpose === "task_attachment" || file.purpose === "submission" ? false : file.owner_id === actor.user.id;
    if (!allowed && file.purpose === "profile_photo") allowed = actor.roles.some(({ role, departmentId }) =>
      role === "super_admin" || (departmentId === file.department_id && ["teacher", "chairman"].includes(role)));
    if (!allowed && file.purpose === "task_attachment") {
      const { data: attachment, error: attachmentError } = await admin.from("task_attachments").select("task_id").eq("upload_file_id", id).maybeSingle();
      if (attachmentError) throw attachmentError;
      if (attachment) {
        const { data: task, error: taskError } = await admin.from("tasks").select("group_id").eq("id", attachment.task_id).maybeSingle();
        if (taskError) throw taskError;
        if (task) allowed = await isGroupMember(task.group_id, actor.user.id) || await isAssignedSupervisor(task.group_id, actor.user.id);
      }
    }
    if (!allowed && file.purpose === "submission") {
      const { data: submission, error: submissionError } = await admin.from("submissions").select("task_id").eq("upload_file_id", id).maybeSingle();
      if (submissionError) throw submissionError;
      if (submission) {
        const { data: task, error: taskError } = await admin.from("tasks").select("group_id").eq("id", submission.task_id).maybeSingle();
        if (taskError) throw taskError;
        if (task) allowed = await isGroupMember(task.group_id, actor.user.id) || await isAssignedSupervisor(task.group_id, actor.user.id);
      }
    }
    if (!allowed) throw new ApiError(404, "not_found", "The file is not available.");
    const { data, error: signingError } = await admin.storage.from(PRIVATE_BUCKET).createSignedUrl(file.object_path, 60);
    if (signingError) throw signingError;
    return NextResponse.json({ url: data.signedUrl, expiresIn: 60 }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}
