import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { portalSchema } from "@/lib/portals/schemas";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["student", "teacher", "chairman", "super_admin"], { request });
    const { id } = await params;
    const admin = getSupabaseAdminClient();
    const { data, error } = await admin.from("academic_sessions").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!data) throw new ApiError(404, "not_found", "Portal not found.");
    const staff = actor.roles.some((r) => (r.role === "chairman" || r.role === "super_admin") && (r.role === "super_admin" || r.departmentId === data.department_id));
    if (!staff) {
      const [{ data: member }, { data: teacher }] = await Promise.all([
        admin.from("session_members").select("status").eq("session_id", id).eq("student_user_id", actor.user.id).eq("status", "active").maybeSingle(),
        admin.from("teacher_sessions").select("teacher_user_id").eq("session_id", id).eq("teacher_user_id", actor.user.id).maybeSingle(),
      ]);
      if (!member && !teacher) throw new ApiError(403, "forbidden", "You are not a member of this portal.");
    }
    return NextResponse.json({ data });
  } catch (error) { return apiErrorResponse(error); }
}

export async function PUT(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { id } = await params;
    const input = await parseJson(request, portalSchema.omit({ departmentId: true, batch: true, name: true }).partial());
    const admin = getSupabaseAdminClient();
    const { data: current, error: readError } = await admin.from("academic_sessions").select("*").eq("id", id).maybeSingle();
    if (readError) throw readError;
    if (!current) throw new ApiError(404, "not_found", "Portal not found.");
    if (!actor.roles.some((r) => (r.role === "chairman" || r.role === "super_admin") && (r.role === "super_admin" || r.departmentId === current.department_id))) throw new ApiError(403, "forbidden", "You cannot manage this portal.");
    const patch: Record<string, unknown> = {};
    const map: Record<string, string> = { groupSizeLimit: "group_size_limit", minimumPreferences: "minimum_preferences", rankingMethod: "ranking_method", defaultCapacity: "default_capacity", markingMode: "marking_mode", rubric: "rubric", evaluatorModes: "evaluator_modes", groupDeadline: "group_deadline", preferenceDeadline: "preference_deadline", retentionDate: "retention_date", status: "status" };
    for (const [key, column] of Object.entries(map)) if (key in input) patch[column] = (input as Record<string, unknown>)[key];
    if (current.status === "closed" && patch.status === "open") throw new ApiError(409, "conflict", "A closed portal cannot be reopened.");
    if (current.status !== "setup" && "ranking_method" in patch) patch.ranking_method = current.ranking_method;
    if (patch.status === "open" && !current.opened_at) patch.opened_at = new Date().toISOString();
    patch.updated_at = new Date().toISOString();
    const { data, error } = await admin.from("academic_sessions").update(patch).eq("id", id).select("*").single();
    if (error) throw error;
    if (current.status !== "setup" && Object.keys(patch).some((key) => key !== "updated_at" && key !== "status" && key !== "opened_at")) {
      await audit({ departmentId: current.department_id, actorId: actor.user.id, action: "portal.rules_changed", recordType: "academic_session", recordId: id, oldValue: current, newValue: data, reason: "Chairman updated portal rules." });
      const { data: members } = await admin.from("session_members").select("student_user_id").eq("session_id", id).eq("status", "active");
      await Promise.all((members ?? []).map((member) => notify({ departmentId: current.department_id, recipientId: member.student_user_id, event: "portal.rules_changed", data: { sessionId: id, name: data.name } })));
    } else if (patch.status === "open") {
      await audit({ departmentId: current.department_id, actorId: actor.user.id, action: "portal.opened", recordType: "academic_session", recordId: id, oldValue: current.status, newValue: "open" });
    }
    return NextResponse.json({ data });
  } catch (error) { return apiErrorResponse(error); }
}
