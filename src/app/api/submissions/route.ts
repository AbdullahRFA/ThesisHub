import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { isAssignedSupervisor, isGroupMember, requireGroup } from "@/lib/tasks/access";
import { notify } from "@/lib/notifications";
import { audit } from "@/lib/audit";
import { createSubmissionSchema } from "@/lib/tasks/submission-schemas";

export async function GET(request: Request) {
  try {
    const actor=await requireUser(request); const taskId=new URL(request.url).searchParams.get("taskId");
    if(!taskId) throw new ApiError(400,"bad_request","taskId is required.");
    const admin=getSupabaseAdminClient(); const {data:task,error}=await admin.from("tasks").select("group_id").eq("id",taskId).maybeSingle();
    if(error)throw error; if(!task || (!await isGroupMember(task.group_id,actor.user.id) && !await isAssignedSupervisor(task.group_id,actor.user.id))) throw new ApiError(404,"not_found","Task not found.");
    const {data,error:listError}=await admin.from("submissions").select("id,version,submitted_at,is_late,status,feedback,demo_video_url,upload_file_id").eq("task_id",taskId).order("version",{ascending:false});
    if(listError)throw listError; return NextResponse.json({data:data??[]},{headers:{"Cache-Control":"no-store"}});
  } catch(error) { return apiErrorResponse(error); }
}
export async function POST(request: Request) {
  try {
    const actor = await requireUser(request);
    if (!actor.roles.some(({ role }) => role === "student")) throw new ApiError(403,"forbidden","Only students can submit work.");
    const input = await parseJson(request,createSubmissionSchema);
    const admin = getSupabaseAdminClient();
    const { data: task,error } = await admin.from("tasks").select("id,group_id,title,stage,deadline,status").eq("id",input.taskId).maybeSingle();
    if (error) throw error;
    if (!task || !await isGroupMember(task.group_id,actor.user.id)) throw new ApiError(404,"not_found","Task not found.");
    if(task.status === "cancelled") throw new ApiError(409,"conflict","Cancelled tasks cannot receive submissions.");
    const { data:file,error:fileError } = await admin.from("upload_files").select("id,owner_id,purpose,scan_status").eq("id",input.fileId).maybeSingle();
    if(fileError) throw fileError;
    if(!file || file.owner_id!==actor.user.id || file.purpose!=="submission" || !["pending_scan","clean"].includes(file.scan_status)) throw new ApiError(400,"bad_request","Finish a valid submission upload before submitting.");
    const { data: row,error: rpcError } = await admin.rpc("create_submission",{p_task_id:task.id,p_file_id:file.id,p_actor_id:actor.user.id,p_demo_video_url:input.demoVideoUrl || null});
    if(rpcError) throw rpcError;
    const group=await requireGroup(task.group_id);
    const { data: session,error:sessionError }=await admin.from("academic_sessions").select("department_id").eq("id",group.session_id).single();
    if(sessionError) throw sessionError;
    const {data: supervisor,error:supervisorError}=await admin.from("allocations").select("teacher_user_id,allocation_runs!inner(status)").eq("group_id",group.id).eq("allocation_runs.status","published").maybeSingle();
    if(supervisorError) throw supervisorError;
    if(supervisor) await notify({departmentId:session.department_id,recipientId:supervisor.teacher_user_id,event:"submission.new",data:{taskId:task.id,submissionId:row.id,groupId:group.id},email:"important"});
    await audit({departmentId:session.department_id,actorId:actor.user.id,action:"submission.created",recordType:"submission",recordId:row.id,newValue:{taskId:task.id,version:row.version,late:row.is_late}});
    return NextResponse.json({data:row},{status:201});
  } catch(error) { return apiErrorResponse(error); }
}
