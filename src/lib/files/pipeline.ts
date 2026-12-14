import "server-only";

import { randomUUID } from "node:crypto";
import { ApiError } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateFileMetadata, validateFileBytes, type FilePurpose } from "@/lib/files/validation";
export { validateFileMetadata, validateFileBytes, isFileDownloadable, type FilePurpose } from "@/lib/files/validation";

export const PRIVATE_BUCKET = "thesis-private";

export async function signedProfilePhotoUrl(ownerId: string, path: string): Promise<string | null> {
  const admin = getSupabaseAdminClient();
  const { data: file, error } = await admin.from("upload_files").select("scan_status, object_path").eq("object_path", path).eq("owner_id", ownerId).maybeSingle();
  if (error) throw error;
  if (!file || file.scan_status !== "clean") return null;
  const { data, error: signingError } = await admin.storage.from(PRIVATE_BUCKET).createSignedUrl(path, 60);
  if (signingError) throw signingError;
  return data.signedUrl;
}

export async function issueUpload(ownerId: string, departmentId: string | null, purpose: FilePurpose, originalName: string, contentType: string, sizeBytes: number, sessionId: string | null = null) {
  const safeName = validateFileMetadata(purpose, originalName, contentType, sizeBytes);
  const admin = getSupabaseAdminClient();
  const id = randomUUID();
  const objectPath = `${ownerId}/${id}`;
  const { error: insertError } = await admin.from("upload_files").insert({
    id, owner_id: ownerId, department_id: departmentId, session_id: sessionId, purpose, object_path: objectPath,
    original_name: safeName, content_type: contentType, size_bytes: sizeBytes, scan_status: "pending_upload",
  });
  if (insertError) throw insertError;
  const { data, error } = await admin.storage.from(PRIVATE_BUCKET).createSignedUploadUrl(objectPath, { upsert: false });
  if (error) {
    await admin.from("upload_files").delete().eq("id", id);
    throw error;
  }
  return { fileId: id, path: data.path, token: data.token, signedUrl: data.signedUrl };
}

export async function completeUpload(fileId: string, ownerId: string) {
  const admin = getSupabaseAdminClient();
  const { data: file, error } = await admin.from("upload_files").select("*").eq("id", fileId).eq("owner_id", ownerId).maybeSingle();
  if (error) throw error;
  if (!file) throw new ApiError(404, "not_found", "Upload not found.");
  if (file.scan_status !== "pending_upload") throw new ApiError(409, "conflict", "This upload was already completed.");
  const { data, error: downloadError } = await admin.storage.from(PRIVATE_BUCKET).download(file.object_path);
  if (downloadError || !data) throw new ApiError(400, "bad_request", "The file has not finished uploading.");
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (bytes.byteLength !== file.size_bytes) throw new ApiError(400, "bad_request", "Uploaded size does not match the declared size.");
  validateFileBytes(file.purpose as FilePurpose, file.content_type, bytes);
  const { error: updateError } = await admin.from("upload_files").update({ scan_status: "pending_scan" }).eq("id", fileId);
  if (updateError) throw updateError;
  if (file.purpose === "profile_photo") {
    const { error: profileError } = await admin.from("profiles").update({ photo_url: file.object_path }).eq("user_id", ownerId);
    if (profileError) throw profileError;
  }
  return { fileId, scanStatus: "pending_scan" as const };
}
