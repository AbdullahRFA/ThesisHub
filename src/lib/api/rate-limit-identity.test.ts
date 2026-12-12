import { describe, expect, it } from "vitest";
import { hashRateLimitSubject } from "@/lib/api/rate-limit-identity";

describe("rate limit identifiers", () => {
  it("stores a keyed digest instead of a user or IP address", () => {
    const digest = hashRateLimitSubject("login", "ip:203.0.113.14", "test-secret");
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(digest).not.toContain("203.0.113.14");
    expect(hashRateLimitSubject("login", "ip:203.0.113.14", "other-secret")).not.toBe(digest);
    expect(hashRateLimitSubject("join", "ip:203.0.113.14", "test-secret")).not.toBe(digest);
  });
});
