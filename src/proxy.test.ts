import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";

describe("security proxy", () => {
  it("sets a per-request CSP nonce and baseline security headers", async () => {
    const request = new NextRequest("https://app.test/");
    const first = await proxy(request);
    const second = await proxy(request);
    const firstPolicy = first.headers.get("content-security-policy") ?? "";
    const secondPolicy = second.headers.get("content-security-policy") ?? "";

    expect(firstPolicy).toContain("default-src 'self'");
    expect(firstPolicy).toContain("script-src 'self' 'nonce-");
    expect(firstPolicy).toMatch(/style-src 'self'; style-src-elem 'self' 'nonce-[^;]+'; style-src-attr 'unsafe-inline'/);
    expect(firstPolicy).toContain("object-src 'none'");
    expect(firstPolicy).not.toBe(secondPolicy);
    expect(first.headers.get("x-content-type-options")).toBe("nosniff");
    expect(first.headers.get("x-frame-options")).toBe("DENY");
  });
});
