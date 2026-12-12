import { rankGroups } from "./ranking";
import type {
  AllocationGroup,
  AllocationInput,
  AllocationReason,
  AllocationResult,
  AllocationTeacher,
  GroupAllocation,
} from "./types";

interface TeacherLoad {
  teacher: AllocationTeacher;
  load: number;
}

function hasFreeCapacity(teacherLoad: TeacherLoad): boolean {
  return teacherLoad.teacher.available && teacherLoad.load < teacherLoad.teacher.capacity;
}

function assignRankedPreferences(
  groups: readonly AllocationGroup[],
  teacherLoads: Map<string, TeacherLoad>,
): { allocations: GroupAllocation[]; remainingGroups: AllocationGroup[] } {
  const allocations: GroupAllocation[] = [];
  const remainingGroups: AllocationGroup[] = [];

  for (const group of groups) {
    const preferences = [...group.preferences].sort(
      (left, right) => left.rank - right.rank || (left.teacherId < right.teacherId ? -1 : 1),
    );
    const skippedFullTeacherIds: string[] = [];
    let assigned: GroupAllocation | undefined;

    for (const preference of preferences) {
      const teacherLoad = teacherLoads.get(preference.teacherId);
      if (!teacherLoad || !teacherLoad.teacher.available) continue;
      if (!hasFreeCapacity(teacherLoad)) {
        skippedFullTeacherIds.push(preference.teacherId);
        continue;
      }

      teacherLoad.load += 1;
      const reason: AllocationReason = {
        code: "preference",
        rank: preference.rank,
        skippedFullTeacherIds,
      };
      assigned = { groupId: group.id, teacherId: preference.teacherId, reason };
      break;
    }

    if (assigned) allocations.push(assigned);
    else remainingGroups.push(group);
  }

  return { allocations, remainingGroups };
}

function matchingTagCount(group: AllocationGroup, teacher: AllocationTeacher): number {
  const teacherTags = new Set(teacher.researchTagIds);
  return group.researchTagIds.reduce(
    (count, tagId) => count + (teacherTags.has(tagId) ? 1 : 0),
    0,
  );
}

function compareLoadRatio(left: TeacherLoad, right: TeacherLoad): number {
  // Both capacities are positive: zero-capacity teachers are excluded before sorting.
  const leftProduct = BigInt(left.load) * BigInt(right.teacher.capacity);
  const rightProduct = BigInt(right.load) * BigInt(left.teacher.capacity);
  return leftProduct === rightProduct ? 0 : leftProduct < rightProduct ? -1 : 1;
}

function validateTeacherCapacity(teachers: readonly AllocationTeacher[]): void {
  for (const teacher of teachers) {
    if (
      !Number.isSafeInteger(teacher.capacity) ||
      teacher.capacity < 0 ||
      !Number.isSafeInteger(teacher.currentLoad) ||
      teacher.currentLoad < 0
    ) {
      throw new RangeError("Teacher capacity and current load must be non-negative safe integers");
    }
  }
}

function chooseFallbackTeacher(
  group: AllocationGroup,
  teacherLoads: Map<string, TeacherLoad>,
): TeacherLoad | undefined {
  return [...teacherLoads.values()]
    .filter((candidate) => candidate.teacher.available && hasFreeCapacity(candidate))
    .sort((left, right) => {
      const ratio = compareLoadRatio(left, right);
      if (ratio !== 0) return ratio;

      const leftMatches = matchingTagCount(group, left.teacher);
      const rightMatches = matchingTagCount(group, right.teacher);
      if (leftMatches !== rightMatches) return rightMatches - leftMatches;
      return left.teacher.id < right.teacher.id ? -1 : left.teacher.id > right.teacher.id ? 1 : 0;
    })[0];
}

function totalFreeCapacity(teacherLoads: Map<string, TeacherLoad>): number {
  let total = 0;
  for (const { teacher, load } of teacherLoads.values()) {
    if (teacher.available && load < teacher.capacity) total += teacher.capacity - load;
  }
  return total;
}

function unverifiedMembers(groups: readonly AllocationGroup[]) {
  return groups.flatMap((group) =>
    group.members
      .filter((member) => !member.cgpaVerified)
      .map(({ userId, name }) => ({ groupId: group.id, userId, name })),
  );
}

/**
 * Allocates groups from a frozen portal snapshot. This function does no I/O and
 * never reads the clock or uses randomness; callers provide portal-local loads.
 */
export function allocateSupervisors(input: AllocationInput): AllocationResult {
  validateTeacherCapacity(input.teachers);
  const teacherLoads = new Map(
    input.teachers.map((teacher) => [teacher.id, { teacher, load: teacher.currentLoad }]),
  );
  const orderedGroups = rankGroups(input.groups, input.rankingMethod);
  const blockingMembers = unverifiedMembers(orderedGroups);
  if (blockingMembers.length > 0) {
    return {
      status: "blocked_unverified_cgpa",
      allocations: [],
      blockingMembers,
      capacityShortage: 0,
    };
  }

  const shortage = Math.max(0, orderedGroups.length - totalFreeCapacity(teacherLoads));
  const { allocations, remainingGroups } = assignRankedPreferences(orderedGroups, teacherLoads);
  const fallbackAllocations: GroupAllocation[] = [];

  for (const group of remainingGroups) {
    const preferenceIds = new Set(group.preferences.map((preference) => preference.teacherId));
    const skippedFullTeacherIds = [...preferenceIds]
      .filter((teacherId) => {
        const teacherLoad = teacherLoads.get(teacherId);
        return Boolean(teacherLoad && teacherLoad.teacher.available && !hasFreeCapacity(teacherLoad));
      })
      .sort();
    const fallback = chooseFallbackTeacher(group, teacherLoads);

    if (!fallback) {
      fallbackAllocations.push({
        groupId: group.id,
        teacherId: null,
        reason: { code: "unallocated_no_capacity" },
      });
      continue;
    }

    fallback.load += 1;
    fallbackAllocations.push({
      groupId: group.id,
      teacherId: fallback.teacher.id,
      reason:
        group.preferences.length === 0
          ? { code: "no_preferences_load_ratio" }
          : { code: "load_ratio_fallback", skippedFullTeacherIds },
    });
  }

  const allocationByGroupId = new Map(
    [...allocations, ...fallbackAllocations].map((allocation) => [allocation.groupId, allocation]),
  );

  return {
    status: "completed",
    allocations: orderedGroups.map((group) => allocationByGroupId.get(group.id)!),
    blockingMembers,
    capacityShortage: shortage,
  };
}
