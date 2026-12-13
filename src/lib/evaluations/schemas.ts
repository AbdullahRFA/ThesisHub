import { z } from "zod";

const evaluatorAssignment = z.object({
  groupId: z.string().uuid(),
  criterion: z.string().trim().min(1).max(120),
  teacherUserIds: z.array(z.string().uuid()).min(1).max(100),
}).superRefine((item, context) => {
  if (new Set(item.teacherUserIds).size !== item.teacherUserIds.length) {
    context.addIssue({ code: "custom", path: ["teacherUserIds"], message: "Choose each evaluator once." });
  }
});

export const evaluatorAssignmentsSchema = z.object({
  assignments: z.array(evaluatorAssignment).min(1).max(500),
}).superRefine((input, context) => {
  const keys = input.assignments.map((item) => `${item.groupId}:${item.criterion.toLocaleLowerCase()}`);
  if (new Set(keys).size !== keys.length) {
    context.addIssue({ code: "custom", path: ["assignments"], message: "Each group criterion can appear once." });
  }
});

export const saveEvaluationSchema = z.object({
  groupId: z.string().uuid(),
  criterion: z.string().trim().min(1).max(120),
  studentUserId: z.string().uuid().nullable(),
  mark: z.number().finite().nonnegative().max(100),
  feedback: z.string().max(4000).nullable().optional(),
  reason: z.string().trim().min(1).max(1000).optional(),
});

export const publishEvaluationsSchema = z.object({
  groupId: z.string().uuid(),
  reason: z.string().trim().min(1).max(1000).optional(),
});
