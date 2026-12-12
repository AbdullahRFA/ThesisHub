import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { studentProfileSchema } from "@/lib/profiles/schemas";

export async function GET(request: Request) {
  try {
    const actor = await requireRole(["student"], { request });
    const admin = getSupabaseAdminClient();
    const [{ data: profile, error: profileError }, { data: record, error: recordError }] = await Promise.all([
      admin.from("profiles").select("user_id, full_name, email, photo_url").eq("user_id", actor.user.id).single(),
      admin.from("student_records").select("student_id, registration_number, batch, cgpa, cgpa_verified, department_id").eq("user_id", actor.user.id).maybeSingle(),
    ]);
    if (profileError || recordError) throw profileError ?? recordError;
    const { data: tags, error: tagsError } = record
      ? await admin.from("student_tags").select("tag_id, tags(id,name)").eq("student_user_id", actor.user.id)
      : { data: [], error: null };
    if (tagsError) throw tagsError;
    const { data: availableTags, error: availableTagsError } = record
      ? await admin.from("tags").select("id,name").eq("department_id", record.department_id).order("name")
      : { data: [], error: null };
    if (availableTagsError) throw availableTagsError;
    const photo = profile.photo_url ? await signedPhoto(admin, profile.photo_url) : null;
    return NextResponse.json({ profile: { ...profile, photo_url: photo }, record, tags: tags ?? [], availableTags: availableTags ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireRole(["student"], { request });
    const input = await parseJson(request, studentProfileSchema);
    const admin = getSupabaseAdminClient();
    const { data: record } = await admin.from("student_records").select("department_id").eq("user_id", actor.user.id).maybeSingle();
    if (input.tagIds.length && !record) throw new ApiError(409, "conflict", "Your official student record must be imported before adding research interests.");
    if (record) {
      await validateTags(admin, input.tagIds, record.department_id);
    }
    const { error: profileError } = await admin.from("profiles").update({ full_name: input.fullName }).eq("user_id", actor.user.id);
    if (profileError) throw profileError;
    if (record) {
      const { error: deleteError } = await admin.from("student_tags").delete().eq("student_user_id", actor.user.id);
      if (deleteError) throw deleteError;
      if (input.tagIds.length) {
        const { error } = await admin.from("student_tags").insert(input.tagIds.map((tag_id) => ({ student_user_id: actor.user.id, tag_id })));
        if (error) throw error;
      }
    }
    return NextResponse.json({ userId: actor.user.id, fullName: input.fullName });
  } catch (error) { return apiErrorResponse(error); }
}

async function validateTags(admin: ReturnType<typeof getSupabaseAdminClient>, tagIds: string[], departmentId: string) {
  if (!tagIds.length) return;
  const { data, error } = await admin.from("tags").select("id").eq("department_id", departmentId).in("id", tagIds);
  if (error) throw error;
  if (data.length !== new Set(tagIds).size) throw new ApiError(400, "bad_request", "One or more research interests are invalid.");
}

async function signedPhoto(admin: ReturnType<typeof getSupabaseAdminClient>, path: string) {
  const { data: file } = await admin.from("upload_files").select("scan_status, object_path").eq("object_path", path).eq("owner_id", path.split("/")[0]).maybeSingle();
  if (!file || file.scan_status !== "clean") return null;
  const { data } = await admin.storage.from("thesis-private").createSignedUrl(path, 60);
  return data?.signedUrl ?? null;
}
