import { z } from "zod";

export const thesisStages = ["proposal", "literature_review", "methodology", "implementation", "testing", "final_thesis", "defense"] as const;
export const thesisStageLabels: Record<(typeof thesisStages)[number], string> = {
  proposal: "Proposal", literature_review: "Literature Review", methodology: "Methodology",
  implementation: "Implementation", testing: "Testing", final_thesis: "Final Thesis", defense: "Defense",
};

const taskFields = {
  title: z.string().trim().min(1).max(160),
  description: z.string().max(10000).default(""),
  stage: z.enum(thesisStages),
  deadline: z.iso.datetime({ offset: true }).nullable().default(null),
  weight: z.number().positive().max(100).multipleOf(0.01),
};

export const createTaskSchema = z.object({ groupId: z.uuid(), ...taskFields });
export const updateTaskSchema = z.object(taskFields);
export const cancelTaskSchema = z.object({ reason: z.string().trim().min(1).max(1000) });
export const attachTaskFilesSchema = z.object({ fileIds: z.array(z.uuid()).min(1).max(10) }).refine((input) => new Set(input.fileIds).size === input.fileIds.length, "File IDs must be unique.");
