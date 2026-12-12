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

/**
 * Allocates groups from a frozen portal snapshot. This function does no I/O and
 * never reads the clock or uses randomness; callers provide portal-local loads.
 */
export function allocateSupervisors(input: AllocationInput): AllocationResult {
  const teacherLoads = new Map(
    input.teachers.map((teacher) => [teacher.id, { teacher, load: teacher.currentLoad }]),
  );
  const orderedGroups = rankGroups(input.groups, input.rankingMethod);
  const { allocations } = assignRankedPreferences(orderedGroups, teacherLoads);

  return {
    status: "completed",
    allocations,
    blockingMembers: [],
    capacityShortage: 0,
  };
}
