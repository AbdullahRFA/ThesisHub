import { describe, expect, it } from "vitest";
import { allocateSupervisors } from "./engine";
import type { AllocationGroup, AllocationInput, AllocationTeacher } from "./types";

function group(
  id: string,
  cgpas: number[],
  teacherIds: string[] = [],
  submittedAt: string | null = "2026-12-01T00:00:00.000Z",
  researchTagIds: string[] = [],
): AllocationGroup {
  return {
    id,
    members: cgpas.map((cgpa, index) => ({
      userId: `${id}-member-${index}`,
      name: `${id} member ${index}`,
      cgpa,
      cgpaVerified: true,
    })),
    preferences: teacherIds.map((teacherId, index) => ({ teacherId, rank: index + 1 })),
    preferenceSubmittedAt: submittedAt,
    researchTagIds,
  };
}

function teacher(
  id: string,
  capacity: number,
  currentLoad = 0,
  researchTagIds: string[] = [],
  available = true,
): AllocationTeacher {
  return { id, capacity, currentLoad, researchTagIds, available };
}

function input(
  groups: AllocationGroup[],
  teachers: AllocationTeacher[],
  rankingMethod: AllocationInput["rankingMethod"] = "highest_member",
): AllocationInput {
  return { groups, teachers, rankingMethod };
}

describe("allocateSupervisors", () => {
  it("gives a contested free slot to the higher ranked group and the next choice to the other", () => {
    const result = allocateSupervisors(
      input(
        [group("lower", [3.5], ["t1", "t2"]), group("higher", [3.9], ["t1", "t2"])],
        [teacher("t1", 1), teacher("t2", 1)],
      ),
    );

    expect(result.allocations).toEqual([
      { groupId: "higher", teacherId: "t1", reason: { code: "preference", rank: 1, skippedFullTeacherIds: [] } },
      { groupId: "lower", teacherId: "t2", reason: { code: "preference", rank: 2, skippedFullTeacherIds: ["t1"] } },
    ]);
  });

  it("uses exact documented tie-breakers and is invariant to shuffled input", () => {
    const groups = [
      group("later", [3.5], ["t1"], "2026-12-02T00:00:00.000Z"),
      group("earlier", [3.5], ["t1"], "2026-12-01T00:00:00.000Z"),
    ];
    const teachers = [teacher("t1", 1)];
    const first = allocateSupervisors(input(groups, teachers));
    const shuffled = allocateSupervisors(input([...groups].reverse(), [...teachers].reverse()));

    expect(first).toEqual(shuffled);
    expect(first.allocations[0]?.groupId).toBe("earlier");
  });

  it("assigns by the lowest load ratio, then matching tags, then teacher ID", () => {
    const result = allocateSupervisors(
      input(
        [group("g", [3.4], ["full"], null, ["systems", "security"])],
        [
          teacher("full", 1, 1),
          teacher("ratio-worse", 4, 2, ["systems", "security"]),
          teacher("ratio-better-b", 4, 1, ["systems"]),
          teacher("ratio-better-a", 4, 1, ["systems"]),
        ],
      ),
    );

    expect(result.allocations[0]).toMatchObject({
      teacherId: "ratio-better-a",
      reason: { code: "load_ratio_fallback", skippedFullTeacherIds: ["full"] },
    });
  });

  it("warns about shortages and leaves groups unallocated without exceeding capacity", () => {
    const result = allocateSupervisors(
      input(
        [group("g3", [3.3]), group("g1", [3.9], ["t1"]), group("g2", [3.6])],
        [teacher("t1", 1), teacher("t2", 1)],
      ),
    );

    expect(result.capacityShortage).toBe(1);
    expect(result.allocations.filter((entry) => entry.teacherId === null)).toHaveLength(1);
    expect(result.allocations.find((entry) => entry.groupId === "g3")?.reason.code).toBe(
      "unallocated_no_capacity",
    );
    for (const currentTeacher of ["t1", "t2"]) {
      expect(result.allocations.filter((entry) => entry.teacherId === currentTeacher)).toHaveLength(1);
    }
  });

  it("compares group averages exactly before considering the highest member", () => {
    const result = allocateSupervisors(
      input(
        [group("pair-a", [3.9, 3.0], ["t1"]), group("pair-b", [3.6, 3.6], ["t1"])],
        [teacher("t1", 1)],
        "group_average",
      ),
    );

    expect(result.allocations[0]?.groupId).toBe("pair-b");
  });

  it("never adds an assignment when capacity is already below current load", () => {
    const result = allocateSupervisors(
      input([group("g", [3.5], ["over-capacity"])], [teacher("over-capacity", 1, 2)]),
    );

    expect(result.capacityShortage).toBe(1);
    expect(result.allocations[0]).toMatchObject({ teacherId: null, reason: { code: "unallocated_no_capacity" } });
  });

  it("blocks the whole run and returns the names of members with unverified CGPA", () => {
    const unverified = group("g", [3.5], ["t1"]);
    unverified.members[0]!.cgpaVerified = false;
    const result = allocateSupervisors(input([unverified], [teacher("t1", 1)]));

    expect(result).toMatchObject({
      status: "blocked_unverified_cgpa",
      allocations: [],
      blockingMembers: [{ groupId: "g", userId: "g-member-0", name: "g member 0" }],
    });
  });

  it("processes groups without preferences last and breaks their ties by group ID", () => {
    const result = allocateSupervisors(
      input(
        [
          group("z-no-pref", [3.9], [], "2026-01-01T00:00:00.000Z"),
          group("b-no-pref", [3.9], [], "2025-01-01T00:00:00.000Z"),
          group("with-pref", [3.0], ["t1"]),
        ],
        [teacher("t1", 3)],
      ),
    );

    expect(result.allocations.map((allocation) => allocation.groupId)).toEqual([
      "with-pref",
      "b-no-pref",
      "z-no-pref",
    ]);
    expect(result.allocations[1]?.reason.code).toBe("no_preferences_load_ratio");
  });

  it("does not divide by zero capacity", () => {
    const result = allocateSupervisors(
      input([group("g", [3.5])], [teacher("zero", 0), teacher("available", 1)]),
    );

    expect(result.allocations[0]?.teacherId).toBe("available");
  });

  it("handles a 1,000 group by 100 teacher input efficiently", () => {
    const teachers = Array.from({ length: 100 }, (_, index) => teacher(`t${index.toString().padStart(3, "0")}`, 10));
    const groups = Array.from({ length: 1_000 }, (_, index) =>
      group(
        `g${index.toString().padStart(4, "0")}`,
        [3 + (index % 10) / 10],
        teachers.map((currentTeacher) => currentTeacher.id),
      ),
    );

    const start = performance.now();
    const result = allocateSupervisors(input(groups, teachers));
    const elapsedMs = performance.now() - start;

    expect(result.allocations).toHaveLength(1_000);
    expect(result.allocations.every((allocation) => allocation.teacherId !== null)).toBe(true);
    expect(elapsedMs).toBeLessThan(2_000);
  });
});
