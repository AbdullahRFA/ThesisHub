import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { apiErrorResponse } from "@/lib/api/errors";
import { completeUpload } from "@/lib/files/pipeline";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireUser(request);
    const { id } = await params;
    const result = await completeUpload(id, actor.user.id);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}
