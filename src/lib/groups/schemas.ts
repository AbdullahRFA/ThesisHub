import { z } from "zod";

export const createGroupSchema = z.object({
  sessionId: z.string().uuid(),
  name: z.string().trim().min(1).max(120).default("Thesis group"),
});

export const updateGroupSchema = z.object({ name: z.string().trim().min(1).max(120) });
export const createInvitationSchema = z.object({ inviteeUserId: z.string().uuid() });
export const invitationDecisionSchema = z.object({ action: z.enum(["accept", "reject", "cancel"]) });
export const chairmanMembershipSchema = z.object({
  action: z.enum(["add", "remove"]),
  reason: z.string().trim().min(5).max(500),
});
export const preferencesSchema = z.object({
  teacherUserIds: z.array(z.string().uuid()).max(200),
}).superRefine((input, context) => {
  if (new Set(input.teacherUserIds).size !== input.teacherUserIds.length) {
    context.addIssue({ code: "custom", path: ["teacherUserIds"], message: "A teacher can be ranked only once." });
  }
});
