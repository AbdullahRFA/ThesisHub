import "server-only";

import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { shouldQueueNotificationEmail } from "@/lib/notifications/notification-policy";

export type NotificationInput = {
  departmentId: string;
  recipientId: string;
  event: string;
  data?: Record<string, unknown>;
  email?: "important" | "none";
  dedupeKey?: string;
};

export async function notify(input: NotificationInput): Promise<string> {
  const queueEmail = shouldQueueNotificationEmail(input.event, input.email);
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from("notifications")
    .upsert({
      department_id: input.departmentId,
      recipient_id: input.recipientId,
      event: input.event,
      data: input.data ?? {},
      email_status: queueEmail ? "pending" : "not_required",
      email_queued_at: queueEmail ? new Date().toISOString() : null,
      email_dedupe_key: input.dedupeKey ?? null,
    }, { onConflict: "email_dedupe_key", ignoreDuplicates: true })
    .select("id")
    .maybeSingle();

  if (error) throw new Error(`Failed to create notification: ${error.message}`);
  if (data) return data.id;
  if (input.dedupeKey) {
    const { data: existing, error: lookupError } = await admin.from("notifications").select("id").eq("email_dedupe_key", input.dedupeKey).single();
    if (lookupError) throw new Error(`Failed to find existing notification: ${lookupError.message}`);
    return existing.id;
  }
  throw new Error("Notification insert did not return an ID.");
}
