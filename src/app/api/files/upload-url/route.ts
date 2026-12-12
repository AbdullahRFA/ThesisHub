import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { issueUpload, type FilePurpose } from "@/lib/files/pipeline";

const schema = z.object({
  purpose: z.enum(["profile_photo", "submission", "task_attachment"]),
  name: z.string().min(1).max(255),
  contentType: z.string().min(1).max(150),
  sizeBytes: z.number().int().positive().max(10 * 1024 * 1024),
});

export async function POST(request: Request) {
  try {
    const actor = await requireUser(request);
    await enforceRateLimit(request, { scope: "files.upload", maxRequests: 20, windowSeconds: 900, userId: actor.user.id });
    const input = await parseJson(request, schema);
    const role = actor.roles.find(({ role }) => role !== "super_admin");
    if (input.purpose === "profile_photo" && !actor.roles.length) throw new ApiError(403, "forbidden", "A role is required to upload a profile photo.");
    if (input.purpose === "submission" && !actor.roles.some(({ role }) => role === "student")) throw new ApiError(403, "forbidden", "Only students can upload submissions.");
    if (input.purpose === "task_attachment" && !actor.roles.some(({ role }) => role === "teacher" || role === "chairman" || role === "super_admin")) throw new ApiError(403, "forbidden", "Staff access is required for task attachments.");
    const result = await issueUpload(actor.user.id, role?.departmentId ?? null, input.purpose as FilePurpose, input.name, input.contentType, input.sizeBytes);
    return NextResponse.json(result, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}
