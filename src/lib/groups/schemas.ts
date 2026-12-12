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
