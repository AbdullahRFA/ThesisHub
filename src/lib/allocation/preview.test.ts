import { describe, expect, it } from "vitest";
import { previewAllocation } from "./preview";
import type { AllocationGroup, AllocationInput } from "./types";

const group = (id: string, name: string, verified: boolean): AllocationGroup => ({
  id,
  members: [{ userId: `${id}-student`, name, cgpa: 3.5, cgpaVerified: verified }],
  preferences: [],
  preferenceSubmittedAt: null,
  researchTagIds: [],
});

const input = (groups: AllocationGroup[]): AllocationInput => ({
  rankingMethod: "highest_member",
  groups,
  teachers: [{ id: "teacher", available: true, capacity: 1, currentLoad: 0, researchTagIds: [] }],
});

describe("allocation pre-run preview", () => {
  it("blocks without partial results and lists names when any eligible member is unverified", () => {
    const preview = previewAllocation(input([group("one", "A Student", true), group("two", "B Student", false)]));
    expect(preview.result.status).toBe("blocked_unverified_cgpa");
    expect(preview.result.allocations).toEqual([]);
    expect(preview.blockingNames).toEqual(["B Student"]);
  });

  it("warns when available capacity cannot cover the eligible group count", () => {
    const preview = previewAllocation(input([group("one", "A Student", true), group("two", "B Student", true)]));
    expect(preview.availableCapacity).toBe(1);
    expect(preview.groupCount).toBe(2);
    expect(preview.shortage).toBe(1);
    expect(preview.result.allocations.some((item) => item.teacherId === null)).toBe(true);
  });

  it("uses the current portal load and ignores unavailable capacity", () => {
    const data = input([group("one", "A Student", true)]);
    data.teachers = [
      { id: "full", available: true, capacity: 1, currentLoad: 1, researchTagIds: [] },
      { id: "off", available: false, capacity: 10, currentLoad: 0, researchTagIds: [] },
    ];
    const preview = previewAllocation(data);
    expect(preview.availableCapacity).toBe(0);
    expect(preview.shortage).toBe(1);
  });
});
