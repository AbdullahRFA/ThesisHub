const emailedEventPrefixes = [
  "group.invitation_received", "portal.rules_changed", "allocation.supervisor_assigned", "task.created",
  "task.deadline_reminder", "group.deadline_reminder", "preferences.deadline_reminder",
  "submission.revision_requested", "evaluation.marks_published", "submission.new",
  "allocation.group_assigned", "evaluation.appointed", "evaluation.evaluators_assigned",
  "portal.join_requested", "allocation.run_completed", "allocation.run_failed",
  "allocation.capacity_shortage", "allocation.unallocated_groups", "portal.retention_approaching",
];

export function shouldQueueNotificationEmail(event: string, preference?: "important" | "none"): boolean {
  if (preference === "important") return true;
  if (preference === "none") return false;
  return emailedEventPrefixes.some((prefix) => event.startsWith(prefix));
}
