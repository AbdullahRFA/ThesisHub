import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { isAssignedSupervisor, isGroupMember, requireGroup, requireSupervisor } from "@/lib/tasks/access";
import { createTaskSchema } from "@/lib/tasks/schemas";
import { calculateApprovedProgress, hasCompleteTaskWeights } from "@/lib/tasks/progress";

export async function GET(request: Request) {
  try {
    const actor = await requireUser(request);
    const groupId = new URL(request.url).searchParams.get("groupId");
    if (!groupId) throw new ApiError(400, "bad_request", "groupId is required.");
    const group = await requireGroup(groupId);
    if (!await isGroupMember(groupId, actor.user.id) && !await isAssignedSupervisor(groupId, actor.user.id)) throw new ApiError(404, "not_found", "Group not found.");
    const admin = getSupabaseAdminClient();
    const { data: tasks, error } = await admin.from("tasks").select("*").eq("group_id", groupId).order("created_at");
    if (error) throw error;
    return NextResponse.json({ data: tasks ?? [], progress: calculateApprovedProgress(tasks ?? []), weightsComplete: hasCompleteTaskWeights(tasks ?? []), currentStage: group.current_stage ?? "proposal" });
  } catch (error) { return apiErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requireUser(request);
    const input = await parseJson(request, createTaskSchema);
    const group = await requireSupervisor(input.groupId, actor.user.id);
    const admin = getSupabaseAdminClient();
    const { data: task, error } = await admin.from("tasks").insert({
      group_id: input.groupId, title: input.title, description: input.description, stage: input.stage,
      deadline: input.deadline, weight: input.weight, created_by: actor.user.id,
    }).select("*").single();
    if (error) throw error;
    const { data: members, error: memberError } = await admin.from("group_members").select("student_user_id").eq("group_id", input.groupId);
    if (memberError) throw memberError;
    const { data: session, error: sessionError } = await admin.from("academic_sessions").select("department_id").eq("id", group.session_id).single();
    if (sessionError) throw sessionError;
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "task.created", recordType: "task", recordId: task.id, newValue: task });
    await Promise.all((members ?? []).map(({ student_user_id }) => notify({ departmentId: session.department_id, recipientId: student_user_id, event: "task.created", data: { groupId: input.groupId, taskId: task.id, title: task.title } })));
    return NextResponse.json({ data: task }, { status: 201 });
  } catch (error) { return apiErrorResponse(error); }
}
