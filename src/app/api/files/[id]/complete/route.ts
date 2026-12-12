import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { apiErrorResponse } from "@/lib/api/errors";
import { completeUpload } from "@/lib/files/pipeline";
import { enforceRateLimit } from "@/lib/api/rate-limit";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireUser(request);
    await enforceRateLimit(request, { scope: "files.complete", maxRequests: 40, windowSeconds: 900, userId: actor.user.id });
    const { id } = await params;
    const result = await completeUpload(id, actor.user.id);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}
