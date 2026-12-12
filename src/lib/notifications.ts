import "server-only";

import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export type NotificationInput = {
  departmentId: string;
  recipientId: string;
  event: string;
  data?: Record<string, unknown>;
  email?: "important" | "none";
};

export async function notify(input: NotificationInput): Promise<string> {
  const queueEmail = input.email === "important";
  const { data, error } = await getSupabaseAdminClient()
    .from("notifications")
    .insert({
      department_id: input.departmentId,
      recipient_id: input.recipientId,
      event: input.event,
      data: input.data ?? {},
      email_status: queueEmail ? "pending" : "not_required",
      email_queued_at: queueEmail ? new Date().toISOString() : null,
    })
    .select("id")
    .single();

  if (error) throw new Error(`Failed to create notification: ${error.message}`);
  return data.id;
}
