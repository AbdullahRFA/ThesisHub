import "server-only";

import { randomUUID } from "node:crypto";
import { ApiError } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const PRIVATE_BUCKET = "thesis-private";
export const FILE_TYPES = {
  profile_photo: ["image/jpeg", "image/png", "image/webp"],
  submission: ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/zip"],
  task_attachment: ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/zip"],
} as const;
export type FilePurpose = keyof typeof FILE_TYPES;

export function validateFileMetadata(purpose: FilePurpose, name: string, contentType: string, size: number) {
  if (!Number.isInteger(size) || size < 1 || size > MAX_FILE_BYTES) {
    throw new ApiError(400, "bad_request", "Files must be between 1 byte and 10 MB.");
  }
  if (!FILE_TYPES[purpose].includes(contentType as never)) {
    throw new ApiError(400, "bad_request", "This file type is not allowed for the selected upload.");
  }
  const safeName = name.trim().replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 255);
  if (!safeName) throw new ApiError(400, "bad_request", "A file name is required.");
  return safeName;
}

export function validateFileBytes(purpose: FilePurpose, contentType: string, bytes: Uint8Array) {
  if (bytes.byteLength < 1 || bytes.byteLength > MAX_FILE_BYTES) throw new ApiError(400, "bad_request", "The uploaded file size is invalid.");
  const starts = (...values: number[]) => values.every((value, index) => bytes[index] === value);
  let valid = false;
  if (purpose === "profile_photo") {
    if (contentType === "image/jpeg") valid = starts(0xff, 0xd8, 0xff);
    if (contentType === "image/png") valid = starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    if (contentType === "image/webp") valid = starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  } else {
    if (contentType === "application/pdf") valid = starts(0x25, 0x50, 0x44, 0x46, 0x2d);
    if (contentType === "application/zip" || contentType.includes("officedocument")) valid = starts(0x50, 0x4b, 0x03, 0x04);
  }
  if (!valid) throw new ApiError(400, "bad_request", "The file content does not match its declared type.");
}

export async function issueUpload(ownerId: string, departmentId: string | null, purpose: FilePurpose, originalName: string, contentType: string, sizeBytes: number) {
  const safeName = validateFileMetadata(purpose, originalName, contentType, sizeBytes);
  const admin = getSupabaseAdminClient();
  const id = randomUUID();
  const objectPath = `${ownerId}/${id}`;
  const { error: insertError } = await admin.from("upload_files").insert({
    id, owner_id: ownerId, department_id: departmentId, purpose, object_path: objectPath,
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
