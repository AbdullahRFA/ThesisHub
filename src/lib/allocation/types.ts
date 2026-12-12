export type AllocationRankingMethod = "highest_member" | "group_average";

export interface AllocationMember {
  userId: string;
  name: string;
  cgpa: number;
  cgpaVerified: boolean;
}

export interface AllocationPreference {
  teacherId: string;
  rank: number;
}

export interface AllocationGroup {
  id: string;
  members: AllocationMember[];
  preferences: AllocationPreference[];
  preferenceSubmittedAt: string | null;
  researchTagIds: string[];
}

export interface AllocationTeacher {
  id: string;
  available: boolean;
  capacity: number;
  currentLoad: number;
  researchTagIds: string[];
}

export interface AllocationInput {
  rankingMethod: AllocationRankingMethod;
  groups: AllocationGroup[];
  teachers: AllocationTeacher[];
}

export type AllocationReason =
  | { code: "preference"; rank: number; skippedFullTeacherIds: string[] }
  | { code: "load_ratio_fallback"; skippedFullTeacherIds: string[] }
  | { code: "no_preferences_load_ratio" }
  | { code: "unallocated_no_capacity" };

export interface GroupAllocation {
  groupId: string;
  teacherId: string | null;
  reason: AllocationReason;
}

export interface AllocationResult {
  status: "completed" | "blocked_unverified_cgpa";
  allocations: GroupAllocation[];
  blockingMembers: Array<{ groupId: string; userId: string; name: string }>;
  capacityShortage: number;
}
