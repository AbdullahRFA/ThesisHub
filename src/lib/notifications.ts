import "server-only";

import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export type NotificationInput = {
  departmentId: string;
  recipientId: string;
  event: string;
  data?: Record<string, unknown>;
  email?: "important" | "none";
};

const emailedEventPrefixes = [
  "group.invitation_", "portal.rules_changed", "allocation.supervisor_assigned", "task.created",
  "task.deadline_reminder", "group.deadline_reminder", "preferences.deadline_reminder",
  "submission.revision_requested", "evaluation.marks_published", "submission.new",
  "allocation.group_assigned", "evaluation.appointed", "evaluation.evaluators_assigned",
  "portal.join_requested", "allocation.run_completed", "allocation.run_failed",
  "allocation.capacity_shortage", "allocation.unallocated_groups", "portal.retention_approaching",
];

function shouldQueueEmail(event: string, preference: NotificationInput["email"]): boolean {
  if (preference === "important") return true;
  if (preference === "none") return false;
  return emailedEventPrefixes.some((prefix) => event.startsWith(prefix));
}

export async function notify(input: NotificationInput): Promise<string> {
  const queueEmail = shouldQueueEmail(input.event, input.email);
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
