import { describe, expect, it } from "vitest";
import { chairmanMembershipSchema, createGroupSchema, createInvitationSchema, invitationDecisionSchema, preferencesSchema } from "@/lib/groups/schemas";

describe("group request schemas", () => {
  it("uses a default group name and trims supplied names", () => {
    const sessionId = "b1000000-0000-4000-8000-000000000006";
    expect(createGroupSchema.parse({ sessionId })).toEqual({ sessionId, name: "Thesis group" });
    expect(createGroupSchema.parse({ sessionId, name: "  Blue Team  " }).name).toBe("Blue Team");
  });

  it("rejects malformed invitation targets and unknown decisions", () => {
    expect(createInvitationSchema.safeParse({ inviteeUserId: "nope" }).success).toBe(false);
    expect(invitationDecisionSchema.safeParse({ action: "accept" }).success).toBe(true);
    expect(invitationDecisionSchema.safeParse({ action: "delete" }).success).toBe(false);
  });

  it("requires a reason for Chairman membership changes", () => {
    expect(chairmanMembershipSchema.safeParse({ action: "add", reason: "Capacity correction" }).success).toBe(true);
    expect(chairmanMembershipSchema.safeParse({ action: "remove", reason: "no" }).success).toBe(false);
  });

  it("accepts a ranked UUID list and rejects duplicate teacher IDs", () => {
    const first = "b1000000-0000-4000-8000-000000000006";
    const second = "b1000000-0000-4000-8000-000000000007";
    expect(preferencesSchema.safeParse({ teacherUserIds: [first, second] }).success).toBe(true);
    expect(preferencesSchema.safeParse({ teacherUserIds: [first, first] }).success).toBe(false);
    expect(preferencesSchema.safeParse({ teacherUserIds: ["not-a-uuid"] }).success).toBe(false);
  });
});
