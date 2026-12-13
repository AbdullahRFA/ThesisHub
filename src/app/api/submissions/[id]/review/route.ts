import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { ApiError,apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireTaskSupervisor } from "@/lib/tasks/access";
import { notify } from "@/lib/notifications";
import { audit } from "@/lib/audit";
import { reviewSubmissionSchema } from "@/lib/tasks/submission-schemas";

export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 try{
  const actor=await requireUser(request); const {id}=await params; const input=await parseJson(request,reviewSubmissionSchema); const admin=getSupabaseAdminClient();
  const {data:before,error}=await admin.from("submissions").select("*,tasks!inner(id,group_id)").eq("id",id).maybeSingle(); if(error)throw error;
  if(!before)throw new ApiError(404,"not_found","Submission not found.");
  await requireTaskSupervisor(before.task_id,actor.user.id);
  const {data:row,error:rpcError}=await admin.rpc("review_submission",{p_submission_id:id,p_actor_id:actor.user.id,p_status:input.decision,p_feedback:input.feedback}); if(rpcError)throw rpcError;
  const group=await admin.from("group_members").select("student_user_id").eq("group_id",before.tasks.group_id); if(group.error)throw group.error;
  const {data:session,error:sessionError}=await admin.from("groups").select("academic_sessions!inner(department_id)").eq("id",before.tasks.group_id).single(); if(sessionError)throw sessionError;
  const departmentId=(session.academic_sessions as unknown as {department_id:string}[])[0].department_id;
  await Promise.all((group.data??[]).map(({student_user_id})=>notify({departmentId,recipientId:student_user_id,event:input.decision==="approved"?"submission.approved":"submission.revision_requested",data:{taskId:before.task_id,submissionId:id,feedback:input.feedback},email:"important"})));
  await audit({departmentId,actorId:actor.user.id,action:input.decision==="approved"?"submission.approved":"submission.revision_requested",recordType:"submission",recordId:id,oldValue:{status:before.status},newValue:{status:row.status,feedback:row.feedback}});
  return NextResponse.json({data:row});
 }catch(error){return apiErrorResponse(error);}
}
