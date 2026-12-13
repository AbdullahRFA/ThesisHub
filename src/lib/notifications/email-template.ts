const eventCopy: Record<string, { subject: string; message: string }> = {
  "group.invitation_received": { subject: "ThesisHub group invitation", message: "You have a group invitation waiting in ThesisHub." },
  "portal.rules_changed": { subject: "Thesis portal rules changed", message: "The rules for one of your thesis portals have changed." },
  "allocation.supervisor_assigned": { subject: "Thesis supervisor assigned", message: "A supervisor has been assigned to your thesis group." },
  "task.created": { subject: "A thesis task is ready", message: "A new task is available for your thesis group." },
  "task.deadline_reminder": { subject: "Thesis task deadline reminder", message: "A thesis task deadline is approaching." },
  "group.deadline_reminder": { subject: "Group formation deadline reminder", message: "The group formation deadline is approaching." },
  "preferences.deadline_reminder": { subject: "Preference deadline reminder", message: "The teacher preference deadline is approaching." },
  "submission.revision_requested": { subject: "Thesis submission needs revision", message: "Your supervisor requested a revision to a thesis submission. Sign in to review the feedback." },
  "evaluation.marks_published": { subject: "Thesis evaluation published", message: "Your thesis evaluation has been published in ThesisHub." },
  "submission.new": { subject: "A thesis submission needs review", message: "A student submitted thesis work for your review." },
  "allocation.group_assigned": { subject: "Thesis group assigned", message: "A thesis group has been assigned to you." },
  "evaluation.appointed": { subject: "You have been appointed as an evaluator", message: "A thesis portal has appointed you to evaluate a criterion." },
  "evaluation.evaluators_assigned": { subject: "Thesis evaluators assigned", message: "Evaluators have been assigned for your thesis group." },
  "portal.join_requested": { subject: "Thesis portal join request", message: "A student requested to join a thesis portal." },
  "allocation.run_completed": { subject: "Allocation run completed", message: "A thesis allocation run completed and is ready for review." },
  "allocation.run_failed": { subject: "Allocation run failed", message: "A thesis allocation run failed. Review the portal in ThesisHub." },
  "allocation.capacity_shortage": { subject: "Thesis supervisor capacity shortage", message: "Available supervisor capacity is below the current allocation demand." },
  "allocation.unallocated_groups": { subject: "Thesis groups need allocation", message: "One or more thesis groups remain unallocated." },
  "portal.retention_approaching": { subject: "Thesis data retention date approaching", message: "A thesis portal is approaching its retention date." },
};

export function renderNotificationEmail(event: string, appUrl: string) {
  const copy = eventCopy[event] ?? { subject: "ThesisHub notification", message: "You have a new ThesisHub notification." };
  const url = new URL("/", appUrl).toString();
  return {
    subject: copy.subject,
    text: `${copy.message}\n\nSign in to ThesisHub: ${url}`,
    html: `<main style="font-family:Arial,sans-serif;line-height:1.5;color:#172554"><h1 style="font-size:20px">${copy.subject}</h1><p>${copy.message}</p><p><a href="${url}">Open ThesisHub</a></p></main>`,
  };
}
