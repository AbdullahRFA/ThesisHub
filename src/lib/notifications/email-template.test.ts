import { describe, expect, it } from "vitest";
import { renderNotificationEmail } from "@/lib/notifications/email-template";

const events = [
  "group.invitation_received", "portal.rules_changed", "allocation.supervisor_assigned", "task.created",
  "task.deadline_reminder", "group.deadline_reminder", "preferences.deadline_reminder",
  "submission.revision_requested", "evaluation.marks_published", "submission.new",
  "allocation.group_assigned", "evaluation.appointed", "evaluation.evaluators_assigned",
  "portal.join_requested", "allocation.run_completed", "allocation.run_failed",
  "allocation.capacity_shortage", "allocation.unallocated_groups", "portal.retention_approaching",
];

describe("notification email templates", () => {
  it.each(events)("has a safe template for %s", (event) => {
    const email = renderNotificationEmail(event, "https://thesishub.example");
    expect(email.subject).not.toBe("ThesisHub notification");
    expect(email.text).toContain("https://thesishub.example/");
    expect(`${email.subject} ${email.text} ${email.html}`).not.toMatch(/cgpa|mark(?:s|s published)?\s*[:=]?\s*\d/i);
  });

  it("does not incorporate record data into email content", () => {
    const email = renderNotificationEmail("evaluation.marks_published", "https://thesishub.example");
    expect(`${email.subject} ${email.text} ${email.html}`).not.toContain("98.75");
    expect(`${email.subject} ${email.text} ${email.html}`).not.toContain("CGPA");
  });
});
