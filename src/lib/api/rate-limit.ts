import "server-only";

import { isIP } from "node:net";
import { ApiError } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { hashRateLimitSubject } from "@/lib/api/rate-limit-identity";

type RateLimitOptions = {
  scope: string;
  maxRequests: number;
  windowSeconds: number;
  userId?: string;
};

type RateLimitBucket = { allowed: boolean; remaining: number; retry_after: number };

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const candidates = forwarded.split(",").map((value) => value.trim()).reverse();
    const proxyAppendedAddress = candidates.find((value) => isIP(value));
    if (proxyAppendedAddress) return proxyAppendedAddress;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp && isIP(realIp) ? realIp : "unknown";
}

async function consumeBucket(
  scope: string,
  subject: string,
  options: RateLimitOptions,
  secret: string,
): Promise<RateLimitBucket> {
  const { data, error } = await getSupabaseAdminClient().rpc("consume_rate_limit", {
    p_subject_hash: hashRateLimitSubject(scope, subject, secret),
    p_scope: scope,
    p_max_requests: options.maxRequests,
    p_window_seconds: options.windowSeconds,
  });

  if (error || !data?.[0]) {
    throw new ApiError(500, "internal_error", "Unable to check the request limit.");
  }
  return data[0] as RateLimitBucket;
}

export async function enforceRateLimit(request: Request, options: RateLimitOptions): Promise<void> {
  const secret = process.env.RATE_LIMIT_HMAC_SECRET;
  if (!secret) throw new ApiError(500, "internal_error", "Rate limiting is not configured.");

  const buckets = [consumeBucket(options.scope, `ip:${clientIp(request)}`, options, secret)];
  if (options.userId) buckets.push(consumeBucket(options.scope, `user:${options.userId}`, options, secret));

  const results = await Promise.all(buckets);
  const blocked = results.find((result) => !result.allowed);
  if (blocked) {
    throw new ApiError(429, "rate_limited", "Too many requests. Try again later.", {
      retryAfter: blocked.retry_after,
    });
  }
}
