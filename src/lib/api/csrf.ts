import { ApiError } from "@/lib/api/errors";

const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function assertSameOrigin(request: Request): void {
  if (!unsafeMethods.has(request.method.toUpperCase())) return;

  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    throw new ApiError(403, "forbidden", "An Origin header is required for this request.");
  }

  let origin: string;
  let trustedOrigin: string;
  try {
    origin = new URL(originHeader).origin;
    trustedOrigin = new URL(process.env.NEXT_PUBLIC_APP_URL ?? request.url).origin;
  } catch {
    throw new ApiError(403, "forbidden", "The request origin is invalid.");
  }

  if (origin !== trustedOrigin || request.headers.get("sec-fetch-site") === "cross-site") {
    throw new ApiError(403, "forbidden", "Cross-origin requests are not allowed.");
  }
}
