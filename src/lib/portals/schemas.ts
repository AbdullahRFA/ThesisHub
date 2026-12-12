import { z } from "zod";

const rubricCriterion = z.object({ name: z.string().trim().min(1).max(100), marks: z.number().positive().max(100) });
export const portalSchema = z.object({
  departmentId: z.string().uuid(), batch: z.string().trim().min(1).max(80), name: z.string().trim().min(1).max(160),
  groupSizeLimit: z.number().int().min(1).max(20).default(2), minimumPreferences: z.number().int().min(0).default(1),
  rankingMethod: z.enum(["highest_member_cgpa", "group_average_cgpa"]).default("highest_member_cgpa"), defaultCapacity: z.number().int().min(0).default(2),
  markingMode: z.enum(["individual", "group"]).default("group"),
  rubric: z.array(rubricCriterion).min(1).max(20).default([
    { name: "Literature Review", marks: 20 }, { name: "Methodology", marks: 20 }, { name: "Implementation", marks: 30 }, { name: "Presentation", marks: 15 }, { name: "Final Report", marks: 15 },
  ]).refine((criteria) => criteria.reduce((sum, item) => sum + item.marks, 0) === 100, "Rubric marks must total 100."),
  evaluatorModes: z.record(z.string(), z.enum(["supervisor", "others", "both"])).default({}),
  groupDeadline: z.string().datetime().nullable().default(null), preferenceDeadline: z.string().datetime().nullable().default(null), retentionDate: z.string().datetime().nullable().default(null),
  status: z.enum(["setup", "open", "closed"]).optional(),
});
export const portalCreateSchema = portalSchema.omit({ status: true });
export const joinCodeSchema = z.object({ expiresAt: z.string().datetime() });
export const joinPortalSchema = z.object({ code: z.string().trim().min(6).max(128) });
export const memberDecisionSchema = z.object({ status: z.enum(["active", "rejected", "removed"]) });
export const teacherEnrolmentSchema = z.object({ teacherUserId: z.string().uuid(), capacity: z.number().int().min(0).optional(), available: z.boolean().default(true) });
export const capacitySchema = z.object({ capacity: z.number().int().min(0), available: z.boolean() });
