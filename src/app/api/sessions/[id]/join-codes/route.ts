import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { joinCodeSchema } from "@/lib/portals/schemas";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
type Context = { params: Promise<{ id: string }> };
export async function POST(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { id } = await params;
    const input = await parseJson(request, joinCodeSchema);
    if (new Date(input.expiresAt).getTime() <= Date.now()) throw new ApiError(400, "bad_request", "Expiry must be in the future.");
    const admin = getSupabaseAdminClient();
    const { data: session, error } = await admin.from("academic_sessions").select("department_id,status").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    if (session.status !== "open") throw new ApiError(409, "conflict", "Join codes can only be issued for an open portal.");
    if (!actor.roles.some((r) => (r.role === "chairman" || r.role === "super_admin") && (r.role === "super_admin" || r.departmentId === session.department_id))) throw new ApiError(403, "forbidden", "You cannot manage this portal.");
    const raw = randomBytes(18).toString("base64url");
    const codeHash = createHash("sha256").update(raw).digest("hex");
    const { data, error: insertError } = await admin.from("session_join_codes").insert({ session_id: id, code_hash: codeHash, code_hint: raw.slice(-4), expires_at: input.expiresAt, created_by: actor.user.id }).select("id,code_hint,expires_at,created_at").single();
    if (insertError) throw insertError;
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "portal.join_code_created", recordType: "session_join_code", recordId: data.id, newValue: { codeHint: data.code_hint, expiresAt: data.expires_at } });
    return NextResponse.json({ data: { ...data, code: raw, link: `${process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin}/student/join?code=${encodeURIComponent(raw)}` } }, { status: 201 });
  } catch (error) { return apiErrorResponse(error); }
}
