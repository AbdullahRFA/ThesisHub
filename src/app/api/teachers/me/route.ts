import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { teacherProfileSchema } from "@/lib/profiles/schemas";
import { signedProfilePhotoUrl } from "@/lib/files/pipeline";

export async function GET(request: Request) {
  try {
    const actor = await requireRole(["teacher"], { request });
    const departmentId = actor.roles.find(({ role }) => role === "teacher")?.departmentId;
    if (!departmentId) throw new ApiError(403, "forbidden", "A department is required for a teacher profile.");
    const admin = getSupabaseAdminClient();
    const { data: profile, error } = await admin.from("profiles").select("user_id, full_name, email, photo_url").eq("user_id", actor.user.id).single();
    if (error) throw error;
    const { data: teacher, error: teacherError } = await admin.from("teacher_profiles").upsert({ user_id: actor.user.id, department_id: departmentId }, { onConflict: "user_id", ignoreDuplicates: true }).select("designation, availability, department_id").maybeSingle();
    if (teacherError) throw teacherError;
    const { data: savedTeacher, error: savedError } = teacher ? { data: teacher, error: null } : await admin.from("teacher_profiles").select("designation, availability, department_id").eq("user_id", actor.user.id).single();
    if (savedError) throw savedError;
    const { data: tags, error: tagsError } = await admin.from("teacher_tags").select("tag_id, tags(id,name)").eq("teacher_user_id", actor.user.id);
    if (tagsError) throw tagsError;
    const { data: availableTags, error: availableTagsError } = await admin.from("tags").select("id,name").eq("department_id", departmentId).order("name");
    if (availableTagsError) throw availableTagsError;
    const photo = profile.photo_url ? await signedProfilePhotoUrl(actor.user.id, profile.photo_url) : null;
    return NextResponse.json({ profile: { ...profile, photo_url: photo }, teacher: savedTeacher, tags: tags ?? [], availableTags: availableTags ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireRole(["teacher"], { request });
    const departmentId = actor.roles.find(({ role }) => role === "teacher")?.departmentId;
    if (!departmentId) throw new ApiError(403, "forbidden", "A department is required for a teacher profile.");
    const input = await parseJson(request, teacherProfileSchema);
    const admin = getSupabaseAdminClient();
    const { data: tags, error: tagsError } = input.tagIds.length
      ? await admin.from("tags").select("id").eq("department_id", departmentId).in("id", input.tagIds)
      : { data: [], error: null };
    if (tagsError) throw tagsError;
    if ((tags ?? []).length !== new Set(input.tagIds).size) throw new ApiError(400, "bad_request", "One or more research areas are invalid.");
    const { error: teacherError } = await admin.from("teacher_profiles").upsert({ user_id: actor.user.id, department_id: departmentId, designation: input.designation, availability: input.availability }, { onConflict: "user_id" });
    if (teacherError) throw teacherError;
    const { error: deleteError } = await admin.from("teacher_tags").delete().eq("teacher_user_id", actor.user.id);
    if (deleteError) throw deleteError;
    if (input.tagIds.length) {
      const { error } = await admin.from("teacher_tags").insert(input.tagIds.map((tag_id) => ({ teacher_user_id: actor.user.id, tag_id })));
      if (error) throw error;
    }
    return NextResponse.json({ userId: actor.user.id, designation: input.designation, availability: input.availability });
  } catch (error) { return apiErrorResponse(error); }
}
