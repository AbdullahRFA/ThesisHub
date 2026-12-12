import { NextResponse } from "next/server";
import { scanPendingFiles } from "@/lib/files/scanner";

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: { code: "unauthorized", message: "Unauthorized." } }, { status: 401 });
  }
  try {
    const results = await scanPendingFiles();
    return NextResponse.json({ processed: results.length, results }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: { code: "internal_error", message: "The file scan job failed." } }, { status: 500 });
  }
}
