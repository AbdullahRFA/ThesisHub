import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { parseJson } from "@/lib/api/validation";
import { joinPortalSchema } from "@/lib/portals/schemas";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { hashJoinCode, isJoinCodeUsable } from "@/lib/portals/join-code";
export async function POST(request: Request) {
  try {
    const actor = await requireRole(["student"], { request });
    await enforceRateLimit(request, { scope: "sessions.join", maxRequests: 10, windowSeconds: 900, userId: actor.user.id });
    const { code } = await parseJson(request, joinPortalSchema);
    const digest = hashJoinCode(code);
    const admin = getSupabaseAdminClient();
    const { data: joinCode, error } = await admin.from("session_join_codes").select("id,session_id,expires_at,revoked_at,academic_sessions!inner(id,department_id,batch,name,status)").eq("code_hash", digest).maybeSingle();
    if (error) throw error;
    if (!joinCode || !isJoinCodeUsable({ expiresAt: joinCode.expires_at, revokedAt: joinCode.revoked_at })) throw new ApiError(400, "bad_request", "This join code is invalid, expired or revoked.");
    const session = joinCode.academic_sessions as unknown as { id: string; department_id: string; batch: string; name: string; status: string };
    if (session.status !== "open") throw new ApiError(409, "conflict", "This portal is not accepting students.");
    const { data: record, error: recordError } = await admin.from("student_records").select("batch,department_id").eq("user_id", actor.user.id).maybeSingle();
    if (recordError) throw recordError;
    const matched = record?.department_id === session.department_id && record.batch.trim().toLowerCase() === session.batch.trim().toLowerCase();
    const status = matched ? "active" : "pending";
    const { data: existing } = await admin.from("session_members").select("status").eq("session_id", session.id).eq("student_user_id", actor.user.id).maybeSingle();
    if (existing?.status === "active") return NextResponse.json({ data: { sessionId: session.id, status: "active", matchedBatch: matched } });
    const { error: memberError } = await admin.from("session_members").upsert({ session_id: session.id, student_user_id: actor.user.id, status, matched_batch: matched, reviewed_by: matched ? actor.user.id : null, reviewed_at: matched ? new Date().toISOString() : null }, { onConflict: "session_id,student_user_id" });
    if (memberError) throw memberError;
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: matched ? "portal.student_joined" : "portal.join_requested", recordType: "session_member", recordId: `${session.id}:${actor.user.id}`, newValue: { status, matchedBatch: matched } });
    if (!matched) {
      const { data: chairs } = await admin.from("user_roles").select("user_id").eq("department_id", session.department_id).eq("role", "chairman");
      await Promise.all((chairs ?? []).map((chair) => notify({ departmentId: session.department_id, recipientId: chair.user_id, event: "portal.join_requested", data: { sessionId: session.id, studentId: actor.user.id } })));
    }
    return NextResponse.json({ data: { sessionId: session.id, name: session.name, status, matchedBatch: matched } }, { status: matched ? 201 : 202 });
  } catch (error) { return apiErrorResponse(error); }
}
