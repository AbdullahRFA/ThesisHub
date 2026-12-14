import { z } from "zod";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

const confirmationSchema = z.object({ confirmation: z.string().min(1).max(300) });
const BATCH_SIZE = 100;

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole(["chairman"], { request });
    const { id } = await params;
    const { confirmation } = await parseJson(request, confirmationSchema);
    const admin = getSupabaseAdminClient();
    const { data: session, error: sessionError } = await admin.from("academic_sessions")
      .select("id,name,department_id,status").eq("id", id).maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    if (!actor.roles.some((role) => role.role === "chairman" && role.departmentId === session.department_id)) throw new ApiError(403, "forbidden", "You cannot delete this portal's data.");
    if (confirmation !== `DELETE ${session.name}`) throw new ApiError(400, "bad_request", `Type DELETE ${session.name} to confirm.`);

    const { data: existing, error: jobError } = await admin.from("retention_deletion_jobs").select("session_id,object_paths,next_path_index,status")
      .eq("session_id", id).maybeSingle();
    if (jobError) throw jobError;
    if (existing?.status === "completed" || session.status === "data_deleted") return Response.json({ status: "completed", nextPathIndex: 0, totalFiles: 0 });
    let job = existing;
    if (!job) {
      const { error } = await admin.rpc("begin_retention_deletion", { p_session_id: id, p_actor_id: actor.user.id });
      if (error && error.code !== "23505") throw error;
      const { data, error: readError } = await admin.from("retention_deletion_jobs").select("session_id,object_paths,next_path_index,status").eq("session_id", id).single();
      if (readError) throw readError;
      job = data;
    }

    const paths = job.object_paths as string[];
    const start = job.next_path_index;
    const batch = paths.slice(start, start + BATCH_SIZE);
    if (batch.length) {
      const { error } = await admin.storage.from("thesis-private").remove(batch);
      if (error) throw new ApiError(500, "internal_error", "File deletion paused. Submit the same confirmation to resume.");
      const nextPathIndex = start + batch.length;
      const { error: progressError } = await admin.from("retention_deletion_jobs").update({ next_path_index: nextPathIndex })
        .eq("session_id", id).eq("status", "in_progress");
      if (progressError) throw new ApiError(500, "internal_error", "Files were processed but progress could not be saved. Retry the same confirmation to resume.");
      return Response.json({ status: "in_progress", nextPathIndex, totalFiles: paths.length, remainingFiles: paths.length - nextPathIndex });
    }
    const { error: finishError } = await admin.rpc("complete_retention_deletion", { p_session_id: id, p_actor_id: actor.user.id });
    if (finishError) throw finishError;
    return Response.json({ status: "completed", nextPathIndex: paths.length, totalFiles: paths.length });
  } catch (error) { return apiErrorResponse(error); }
}
