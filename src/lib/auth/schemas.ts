import { z } from "zod";

const email = z.email().trim().toLowerCase();
const password = z.string().min(10).max(128);

export const signUpSchema = z.object({
  fullName: z.string().trim().min(1).max(160),
  email,
  password,
});
export const loginSchema = z.object({ email, password: z.string().min(1).max(128) });
export const emailSchema = z.object({ email });
export const inviteSchema = z.object({
  email,
  fullName: z.string().trim().max(160).optional(),
  role: z.enum(["teacher", "chairman"]),
  departmentId: z.uuid().optional(),
  department: z.object({ name: z.string().trim().min(1).max(160), code: z.string().trim().regex(/^[A-Z0-9]{2,20}$/) }).optional(),
});
export const updateUserSchema = z.object({
  active: z.boolean().optional(),
  addRole: z.enum(["teacher", "chairman"]).optional(),
  removeRole: z.enum(["teacher", "chairman"]).optional(),
  departmentId: z.uuid().optional(),
}).refine((data) => Object.keys(data).length > 0, "Provide a change to apply.");
export const departmentSchema = z.object({
  name: z.string().trim().min(1).max(160),
  code: z.string().trim().regex(/^[A-Z0-9]{2,20}$/),
  timezone: z.string().trim().min(1).max(100).default("Asia/Dhaka"),
});
