import { describe, expect, it } from "vitest";
import { evaluatorAssignmentsSchema, saveEvaluationSchema } from "@/lib/evaluations/schemas";

describe("evaluation request schemas", () => {
  it("accepts distinct evaluator appointments for separate group criteria", () => {
    const result = evaluatorAssignmentsSchema.safeParse({
      assignments: [
        { groupId: "10000000-0000-4000-8000-000000000001", criterion: "Methodology", teacherUserIds: ["10000000-0000-4000-8000-000000000002"] },
        { groupId: "10000000-0000-4000-8000-000000000001", criterion: "Implementation", teacherUserIds: ["10000000-0000-4000-8000-000000000003"] },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("rejects duplicate appointments and repeated evaluators", () => {
    const groupId = "10000000-0000-4000-8000-000000000001";
    const teacherId = "10000000-0000-4000-8000-000000000002";
    expect(evaluatorAssignmentsSchema.safeParse({ assignments: [
      { groupId, criterion: "Literature Review", teacherUserIds: [teacherId, teacherId] },
      { groupId, criterion: "Literature Review", teacherUserIds: [teacherId] },
    ] }).success).toBe(false);
  });

  it("accepts a shared mark and rejects negative or malformed marks", () => {
    const valid = { groupId: "10000000-0000-4000-8000-000000000001", criterion: "Implementation", studentUserId: null, mark: 24.5 };
    expect(saveEvaluationSchema.safeParse(valid).success).toBe(true);
    expect(saveEvaluationSchema.safeParse({ ...valid, mark: -1 }).success).toBe(false);
    expect(saveEvaluationSchema.safeParse({ ...valid, mark: Number.NaN }).success).toBe(false);
  });
});
