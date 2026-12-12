import "server-only";

import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { PRIVATE_BUCKET, validateFileBytes, type FilePurpose } from "@/lib/files/pipeline";
import { scanWithClamAV } from "@/lib/files/clamav";

export async function scanPendingFiles(limit = 20) {
  const admin = getSupabaseAdminClient();
  const { data: files, error } = await admin.from("upload_files")
    .select("id, object_path, purpose, content_type, scan_attempts")
    .in("scan_status", ["pending_upload", "pending_scan", "scan_error"])
    .lt("scan_attempts", 8)
    .order("created_at").limit(limit);
  if (error) throw error;

  const results: Array<{ id: string; status: string; error?: string }> = [];
  for (const file of files ?? []) {
    const { error: updateError } = await admin.from("upload_files").update({ scan_attempts: file.scan_attempts + 1, scan_status: "pending_scan", scan_error: null }).eq("id", file.id);
    if (updateError) throw updateError;
    try {
      const { data, error: downloadError } = await admin.storage.from(PRIVATE_BUCKET).download(file.object_path);
      if (downloadError || !data) throw new Error("Uploaded object is missing from private storage.");
      const bytes = new Uint8Array(await data.arrayBuffer());
      validateFileBytes(file.purpose as FilePurpose, file.content_type, bytes);
      const verdict = await scanWithClamAV(bytes);
      if (verdict.clean) {
        const { error: saveError } = await admin.from("upload_files").update({ scan_status: "clean", scanned_at: new Date().toISOString() }).eq("id", file.id);
        if (saveError) throw saveError;
        results.push({ id: file.id, status: "clean" });
      } else {
        const { error: saveError } = await admin.from("upload_files").update({ scan_status: "rejected", scan_error: verdict.reason, scanned_at: new Date().toISOString() }).eq("id", file.id);
        if (saveError) throw saveError;
        results.push({ id: file.id, status: "rejected" });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Scanner error.";
      await admin.from("upload_files").update({ scan_status: "scan_error", scan_error: message.slice(0, 500) }).eq("id", file.id);
      results.push({ id: file.id, status: "scan_error", error: message });
    }
  }
  return results;
}
