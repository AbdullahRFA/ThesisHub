import { describe, expect, it } from "vitest";
import { chairmanMembershipSchema, createGroupSchema, createInvitationSchema, invitationDecisionSchema } from "@/lib/groups/schemas";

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
});
