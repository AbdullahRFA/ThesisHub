import { NextResponse } from "next/server";
import { requireRole, requireUser } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { saveEvaluationSchema } from "@/lib/evaluations/schemas";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { isGroupMember } from "@/lib/tasks/access";

export async function GET(request: Request) {
  try {
    const actor = await requireUser(request);
    const groupId = new URL(request.url).searchParams.get("groupId");
    if (!groupId) throw new ApiError(400, "bad_request", "groupId is required.");
    const admin = getSupabaseAdminClient();
    const { data: group, error: groupError } = await admin.from("groups").select("id,name,session_id,state").eq("id", groupId).maybeSingle();
    if (groupError) throw groupError;
    if (!group) throw new ApiError(404, "not_found", "Group not found.");
    const { data: session, error: sessionError } = await admin.from("academic_sessions").select("department_id,marking_mode,rubric").eq("id", group.session_id).single();
    if (sessionError) throw sessionError;
    const chairman = actor.roles.some((role) => role.role === "super_admin" || (role.role === "chairman" && role.departmentId === session.department_id));
    const student = actor.roles.some((role) => role.role === "student") && await isGroupMember(groupId, actor.user.id);
    const teacher = actor.roles.some((role) => role.role === "teacher" && role.departmentId === session.department_id);
    let assignmentQuery = admin.from("evaluator_assignments").select("id,criterion,evaluator_user_id,group_id").eq("group_id", groupId);
    if (!chairman && teacher) assignmentQuery = assignmentQuery.eq("evaluator_user_id", actor.user.id);
    const { data: assignments, error: assignmentsError } = await assignmentQuery;
    if (assignmentsError) throw assignmentsError;
    if (!chairman && !student && (!teacher || !assignments?.length)) throw new ApiError(404, "not_found", "Evaluation not found.");
    const myAssignments = (assignments ?? []).filter((assignment) => assignment.evaluator_user_id === actor.user.id);
    const assignmentIds = (assignments ?? []).map((assignment) => assignment.id);
    let visibleRows = [] as Array<Record<string, unknown>>;
    let results = [] as Array<Record<string, unknown>>;
    if (student && !chairman) {
      const { data, error } = await admin.from("evaluation_results").select("id,student_user_id,criterion_averages,total,status,published_at,updated_at")
        .eq("group_id", groupId).eq("student_user_id", actor.user.id).in("status", ["published", "amended"]);
      if (error) throw error;
      results = data ?? [];
    } else {
      let query = admin.from("evaluations").select("id,assignment_id,criterion,student_user_id,mark,feedback,status,published_at,updated_at").eq("group_id", groupId);
      if (!chairman) query = assignmentIds.length ? query.in("assignment_id", assignmentIds) : query.eq("id", "00000000-0000-0000-0000-000000000000");
      const { data, error } = await query.order("criterion");
      if (error) throw error;
      visibleRows = data ?? [];
      if (chairman) {
        const { data: resultRows, error: resultsError } = await admin.from("evaluation_results").select("id,student_user_id,criterion_averages,total,status,published_at,updated_at").eq("group_id", groupId);
        if (resultsError) throw resultsError;
        results = resultRows ?? [];
      }
    }
    const { data: groupMembers, error: membersError } = !student
      ? await admin.from("group_members").select("student_user_id,profiles!inner(full_name)").eq("group_id", groupId)
      : { data: [], error: null };
    if (membersError) throw membersError;
    const members = (groupMembers ?? []).map((member) => ({ userId: member.student_user_id, name: (member.profiles as unknown as { full_name: string }).full_name }));
    return NextResponse.json({ data: visibleRows, results, assignments: chairman ? assignments ?? [] : student ? [] : myAssignments, myAssignments, members, canMark: teacher && myAssignments.length > 0, group, session }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const actor = await requireRole(["teacher"], { request });
    const input = await parseJson(request, saveEvaluationSchema);
    const admin = getSupabaseAdminClient();
    const { data, error } = await admin.rpc("save_evaluation_mark", {
      p_group_id: input.groupId,
      p_criterion: input.criterion,
      p_actor_id: actor.user.id,
      p_student_user_id: input.studentUserId,
      p_mark: input.mark,
      p_feedback: input.feedback ?? null,
      p_reason: input.reason ?? null,
    });
    if (error) {
      if (error.code === "42501") throw new ApiError(403, "forbidden", "You are not appointed to mark this criterion.");
      if (error.code === "P0002") throw new ApiError(404, "not_found", error.message);
      if (error.code === "22023") throw new ApiError(400, "bad_request", error.message);
      if (error.code === "23514") throw new ApiError(409, "conflict", error.message);
      throw error;
    }
    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
