import { NextResponse } from "next/server";
import { requireRole, requireUser } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { saveEvaluationSchema } from "@/lib/evaluations/schemas";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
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
    let query = admin.from("evaluations").select("id,assignment_id,criterion,student_user_id,mark,feedback,status,published_at,updated_at").eq("group_id", groupId);
    if (student && !chairman) query = query.in("status", ["published", "amended"]);
    else if (!chairman) query = assignmentIds.length ? query.in("assignment_id", assignmentIds) : query.eq("id", "00000000-0000-0000-0000-000000000000");
    const { data: rows, error: evaluationsError } = await query.order("criterion");
    if (evaluationsError) throw evaluationsError;
    const visibleRows = student && !chairman ? (rows ?? []).filter((row) => row.student_user_id === null || row.student_user_id === actor.user.id) : rows ?? [];
    const { data: groupMembers, error: membersError } = !student
      ? await admin.from("group_members").select("student_user_id,profiles!inner(full_name)").eq("group_id", groupId)
      : { data: [], error: null };
    if (membersError) throw membersError;
    const members = (groupMembers ?? []).map((member) => ({ userId: member.student_user_id, name: (member.profiles as unknown as { full_name: string }).full_name }));
    return NextResponse.json({ data: visibleRows, assignments: chairman ? assignments ?? [] : student ? [] : myAssignments, myAssignments, members, canMark: teacher && myAssignments.length > 0, group, session }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const actor = await requireRole(["teacher"], { request });
    const input = await parseJson(request, saveEvaluationSchema);
    const admin = getSupabaseAdminClient();
    const { data: group, error: groupError } = await admin.from("groups").select("id,session_id").eq("id", input.groupId).maybeSingle();
    if (groupError) throw groupError;
    if (!group) throw new ApiError(404, "not_found", "Group not found.");
    const { data: session, error: sessionError } = await admin.from("academic_sessions").select("department_id,marking_mode,rubric").eq("id", group.session_id).single();
    if (sessionError) throw sessionError;
    if (!actor.roles.some((role) => role.role === "teacher" && role.departmentId === session.department_id)) throw new ApiError(403, "forbidden", "You cannot mark this portal.");
    const { data: criterion, error: assignmentError } = await admin.from("evaluator_assignments")
      .select("id").eq("group_id", group.id).eq("criterion", input.criterion).eq("evaluator_user_id", actor.user.id).maybeSingle();
    if (assignmentError) throw assignmentError;
    if (!criterion) throw new ApiError(403, "forbidden", "You are not appointed for this group criterion.");
    const rubric = Array.isArray(session.rubric) ? session.rubric as Array<{ name: string; marks: number }> : [];
    const maximum = rubric.find((item) => item.name === input.criterion)?.marks;
    if (maximum === undefined) throw new ApiError(400, "bad_request", "Criterion is not part of the portal rubric.");
    if (input.mark > maximum) throw new ApiError(400, "bad_request", `Mark cannot exceed ${maximum}.`);
    if (session.marking_mode === "group" && input.studentUserId !== null) throw new ApiError(400, "bad_request", "Group marking uses one shared mark.");
    if (session.marking_mode === "individual" && input.studentUserId === null) throw new ApiError(400, "bad_request", "Individual marking requires a group member.");
    if (input.studentUserId && !await isGroupMember(group.id, input.studentUserId)) throw new ApiError(404, "not_found", "Student is not a member of this group.");
    const { data: oldRow, error: oldError } = await admin.from("evaluations").select("*").eq("assignment_id", criterion.id).is("student_user_id", input.studentUserId).maybeSingle();
    if (oldError) throw oldError;
    const published = oldRow && oldRow.status !== "draft";
    if (published && !input.reason) throw new ApiError(400, "bad_request", "A reason is required to amend a published mark.");
    const status = published ? "amended" : "draft";
    const values = {
      assignment_id: criterion.id, group_id: group.id, session_id: group.session_id,
      criterion: input.criterion, student_user_id: input.studentUserId, mark: input.mark,
      feedback: input.feedback ?? null, status,
      published_at: published ? oldRow.published_at : null,
      updated_at: new Date().toISOString(),
    };
    const write = oldRow
      ? await admin.from("evaluations").update(values).eq("id", oldRow.id).select("*").single()
      : await admin.from("evaluations").insert(values).select("*").single();
    if (write.error) throw write.error;
    const membersResult = await admin.from("group_members").select("student_user_id").eq("group_id", group.id);
    if (membersResult.error) throw membersResult.error;
    await audit({
      departmentId: session.department_id, actorId: actor.user.id,
      action: published ? "evaluation.mark_amended" : oldRow ? "evaluation.mark_draft_updated" : "evaluation.mark_draft_saved",
      recordType: "evaluation", recordId: write.data.id,
      oldValue: oldRow ? { mark: oldRow.mark, feedback: oldRow.feedback, status: oldRow.status } : null,
      newValue: { mark: write.data.mark, feedback: write.data.feedback, status: write.data.status },
      reason: published ? input.reason : null,
    });
    if (published) await Promise.all((membersResult.data ?? []).map((member) => notify({
      departmentId: session.department_id, recipientId: member.student_user_id,
      event: "evaluation.mark_amended", data: { groupId: group.id, criterion: input.criterion }, email: "important",
    })));
    return NextResponse.json({ data: write.data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
