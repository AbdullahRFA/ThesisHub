import { describe, expect, it } from "vitest";
import { emailRetryDelaySeconds, resendIdempotencyKey, resendRequestIntervalMs } from "@/lib/notifications/retry";

describe("email retry behavior", () => {
  it("uses capped exponential backoff and respects Resend retry-after", () => {
    expect(emailRetryDelaySeconds(1)).toBe(60);
    expect(emailRetryDelaySeconds(2)).toBe(120);
    expect(emailRetryDelaySeconds(8)).toBe(7680);
    expect(emailRetryDelaySeconds(12)).toBe(21600);
    expect(emailRetryDelaySeconds(1, 3600)).toBe(3600);
  });

  it("uses one stable Resend idempotency key for every retry of a notification", () => {
    expect(resendIdempotencyKey("notice-123")).toBe(resendIdempotencyKey("notice-123"));
    expect(resendIdempotencyKey("notice-123")).toBe("notification/notice-123");
  });

  it("paces sends using Resend's current response limit with a conservative fallback", () => {
    expect(resendRequestIntervalMs("10")).toBe(250);
    expect(resendRequestIntervalMs("2")).toBe(500);
    expect(resendRequestIntervalMs(null)).toBe(1000);
  });
});
