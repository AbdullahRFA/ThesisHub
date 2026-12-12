import { NextResponse } from "next/server";
import { ZodError } from "zod";

export type ApiErrorCode =
  | "bad_request"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "internal_error";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function apiErrorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    const retryAfter = error.code === "rate_limited" ? error.details.retryAfter : undefined;
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      {
        status: error.status,
        headers: typeof retryAfter === "number" ? { "Retry-After": String(retryAfter) } : undefined,
      },
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "bad_request",
          message: "The request input is invalid.",
          details: { issues: error.issues.map(({ path, message, code }) => ({ path, message, code })) },
        },
      },
      { status: 400 },
    );
  }

  return NextResponse.json(
    { error: { code: "internal_error", message: "An unexpected error occurred.", details: {} } },
    { status: 500 },
  );
}
