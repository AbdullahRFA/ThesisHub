import { describe, expect, it } from "vitest";
import { portalSchema, joinPortalSchema } from "@/lib/portals/schemas";
import { hashJoinCode, isJoinCodeUsable } from "@/lib/portals/join-code";

const base = { departmentId: "00000000-0000-4000-8000-000000000001", batch: "2026", name: "Thesis 2026" };
describe("portal setup validation", () => {
  it("applies portal defaults and the 100 mark rubric", () => {
    const parsed = portalSchema.parse(base);
    expect(parsed.groupSizeLimit).toBe(2);
    expect(parsed.minimumPreferences).toBe(1);
    expect(parsed.defaultCapacity).toBe(2);
    expect(parsed.rubric.reduce((n, item) => n + item.marks, 0)).toBe(100);
  });
  it("rejects rubric totals other than 100 and invalid settings", () => {
    expect(portalSchema.safeParse({ ...base, rubric: [{ name: "Only", marks: 99 }] }).success).toBe(false);
    expect(portalSchema.safeParse({ ...base, groupSizeLimit: 0 }).success).toBe(false);
    expect(portalSchema.safeParse({ ...base, minimumPreferences: -1 }).success).toBe(false);
  });
  it("requires a bounded join code string", () => {
    expect(joinPortalSchema.safeParse({ code: "abc" }).success).toBe(false);
    expect(joinPortalSchema.safeParse({ code: "valid-code-123" }).success).toBe(true);
  });
});
describe("join code checks", () => {
  it("hashes raw codes and refuses expired or revoked codes", () => {
    expect(hashJoinCode("secret-code")).not.toBe("secret-code");
    expect(isJoinCodeUsable({ expiresAt: "2030-01-01T00:00:00.000Z", revokedAt: null }, Date.parse("2029-01-01T00:00:00Z"))).toBe(true);
    expect(isJoinCodeUsable({ expiresAt: "2020-01-01T00:00:00.000Z", revokedAt: null }, Date.parse("2021-01-01T00:00:00Z"))).toBe(false);
    expect(isJoinCodeUsable({ expiresAt: "2030-01-01T00:00:00.000Z", revokedAt: "2029-01-01T00:00:00Z" }, Date.parse("2028-01-01T00:00:00Z"))).toBe(false);
  });
});
