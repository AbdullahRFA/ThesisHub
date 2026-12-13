import { describe, expect, it } from "vitest";
import { shouldQueueNotificationEmail } from "@/lib/notifications/notification-policy";

const srsEvents = [
  "group.invitation_received", "portal.rules_changed", "allocation.supervisor_assigned", "task.created",
  "task.deadline_reminder", "group.deadline_reminder", "preferences.deadline_reminder",
  "submission.revision_requested", "evaluation.marks_published", "submission.new",
  "allocation.group_assigned", "evaluation.appointed", "evaluation.evaluators_assigned",
  "portal.join_requested", "allocation.run_completed", "allocation.run_failed",
  "allocation.capacity_shortage", "allocation.unallocated_groups", "portal.retention_approaching",
];

describe("SRS notification email policy", () => {
  it.each(srsEvents)("queues %s for email", (event) => {
    expect(shouldQueueNotificationEmail(event)).toBe(true);
  });

  it("honors an explicit no-email preference and explicit important events", () => {
    expect(shouldQueueNotificationEmail("task.created", "none")).toBe(false);
    expect(shouldQueueNotificationEmail("submission.approved", "important")).toBe(true);
    expect(shouldQueueNotificationEmail("group.invitation_received.extra")).toBe(true);
  });
});
