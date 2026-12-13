import { z } from "zod";

export const createSubmissionSchema = z.object({
  taskId: z.string().uuid(),
  fileId: z.string().uuid(),
  demoVideoUrl: z.union([z.string().url().max(2048).refine((value) => value.startsWith("https://") || value.startsWith("http://")), z.literal("")]).optional(),
});

export const reviewSubmissionSchema = z.object({
  decision: z.enum(["approved", "revision_requested"]),
  feedback: z.string().trim().min(1).max(5000),
});
