import { allocateSupervisors } from "./engine";
import type { AllocationInput, AllocationResult } from "./types";

export interface AllocationPreview {
  result: AllocationResult;
  blockingNames: string[];
  availableCapacity: number;
  groupCount: number;
  shortage: number;
}

/** Provides pre-run checks and warnings while preserving the Feature 08 engine as the sole allocator. */
export function previewAllocation(input: AllocationInput): AllocationPreview {
  const availableCapacity = input.teachers.reduce((total, teacher) =>
    total + (teacher.available ? Math.max(0, teacher.capacity - teacher.currentLoad) : 0), 0);
  const result = allocateSupervisors(input);
  return {
    result,
    blockingNames: [...new Set(result.blockingMembers.map((member) => member.name))].sort((a, b) => a.localeCompare(b)),
    availableCapacity,
    groupCount: input.groups.length,
    shortage: result.status === "completed" ? result.capacityShortage : 0,
  };
}
