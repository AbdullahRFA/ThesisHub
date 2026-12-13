import { describe, expect, it } from "vitest";
import { calculateApprovedProgress, hasCompleteTaskWeights, isStageApproved } from "@/lib/tasks/progress";
import { attachTaskFilesSchema, createTaskSchema, thesisStages } from "@/lib/tasks/schemas";

describe("task rules", () => {
  it("counts approved task weights only", () => {
    expect(calculateApprovedProgress([{ weight: 25, status: "approved" }, { weight: 75, status: "open" }, { weight: 10, status: "cancelled" }])).toBe(25);
  });
  it("requires active tasks to total exactly 100 percent", () => {
    expect(hasCompleteTaskWeights([{ weight: 40, status: "approved" }, { weight: 60, status: "open" }])).toBe(true);
    expect(hasCompleteTaskWeights([{ weight: 40, status: "open" }, { weight: 59.99, status: "open" }])).toBe(false);
    expect(hasCompleteTaskWeights([{ weight: 40, status: "open" }, { weight: 60, status: "cancelled" }])).toBe(false);
  });
  it("exposes the required stage order and rejects duplicate attachments", () => {
    expect(thesisStages).toEqual(["proposal", "literature_review", "methodology", "implementation", "testing", "final_thesis", "defense"]);
    expect(attachTaskFilesSchema.safeParse({ fileIds: ["11111111-1111-4111-8111-111111111111", "11111111-1111-4111-8111-111111111111"] }).success).toBe(false);
    expect(createTaskSchema.safeParse({ groupId: "11111111-1111-4111-8111-111111111111", title: "Task", stage: "proposal", weight: 100 }).success).toBe(true);
  });
  it("blocks advancement until every open task in the current stage is approved", () => {
    expect(isStageApproved([{ stage: "proposal", status: "approved" }, { stage: "proposal", status: "open" }], "proposal")).toBe(false);
    expect(isStageApproved([{ stage: "proposal", status: "approved" }, { stage: "testing", status: "open" }], "proposal")).toBe(true);
  });
});
