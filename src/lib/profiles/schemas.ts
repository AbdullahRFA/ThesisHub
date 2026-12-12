import { z } from "zod";

export const studentProfileSchema = z.object({
  fullName: z.string().trim().min(1).max(160),
  tagIds: z.array(z.string().uuid()).max(40).default([]),
});

export const teacherProfileSchema = z.object({
  designation: z.string().trim().max(160),
  availability: z.boolean(),
  tagIds: z.array(z.string().uuid()).max(40).default([]),
});

export const cgpaVerifySchema = z.object({
  cgpa: z.number().min(0).max(4),
  reason: z.string().trim().min(1).max(500),
});
