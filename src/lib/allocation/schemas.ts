import { z } from "zod";

export const createAllocationRunSchema = z.object({ sessionId: z.string().uuid() });
export const allocationOverrideSchema = z.object({
  groupId: z.string().uuid(),
  teacherId: z.string().uuid().nullable(),
  reason: z.string().trim().min(1).max(1000),
});
