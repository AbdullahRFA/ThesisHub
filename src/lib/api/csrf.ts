import { ApiError } from "@/lib/api/errors";

const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function isLoopback(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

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

  let matchesTrustedOrigin = origin === trustedOrigin;
  if (!matchesTrustedOrigin && process.env.NODE_ENV === "development") {
    const requestOrigin = new URL(origin);
    const trusted = new URL(trustedOrigin);
    matchesTrustedOrigin = requestOrigin.protocol === "http:"
      && trusted.protocol === "http:"
      && requestOrigin.port === trusted.port
      && isLoopback(requestOrigin.hostname)
      && isLoopback(trusted.hostname);
  }

  if (!matchesTrustedOrigin || request.headers.get("sec-fetch-site") === "cross-site") {
    throw new ApiError(403, "forbidden", "Cross-origin requests are not allowed.");
  }
}
