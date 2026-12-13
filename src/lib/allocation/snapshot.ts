import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { AllocationGroup, AllocationInput, AllocationTeacher } from "./types";

type Row = Record<string, unknown>;

function rows<T extends Row>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

function assertQuery<T>(result: { data: T | null; error: { message: string } | null }, label: string): T {
  if (result.error) throw new Error(`Unable to read allocation ${label}: ${result.error.message}`);
  return result.data as T;
}

export interface AllocationSnapshot {
  sessionId: string;
  departmentId: string;
  rankingMethod: AllocationInput["rankingMethod"];
  input: AllocationInput;
  groupNames: Record<string, string>;
  teacherNames: Record<string, string>;
  eligibleGroupCount: number;
  freeCapacity: number;
}

/** Loads a portal-local frozen input for the shared Feature 08 allocation function. */
export async function loadAllocationSnapshot(admin: SupabaseClient, sessionId: string): Promise<AllocationSnapshot> {
  const sessionResult = await admin.from("academic_sessions")
    .select("id,department_id,ranking_method,status")
    .eq("id", sessionId).maybeSingle();
  const session = assertQuery(sessionResult, "portal");
  if (!session) throw new Error("Portal not found.");
  const rankingMethod = session.ranking_method === "group_average_cgpa" ? "group_average" : "highest_member";

  const [{ data: groupRows, error: groupError }, { data: teacherRows, error: teacherError }, { data: previousRows, error: previousError }] = await Promise.all([
    admin.from("groups").select("id,name,state,preference_submitted_at").eq("session_id", sessionId).in("state", ["pending", "active"]).order("id"),
    admin.from("teacher_sessions").select("teacher_user_id,capacity,available,teacher_profiles!inner(user_id,profiles!inner(full_name))").eq("session_id", sessionId),
    admin.from("allocations").select("teacher_user_id,allocation_runs!inner(status)").eq("session_id", sessionId).not("teacher_user_id", "is", null),
  ]);
  if (groupError || teacherError || previousError) throw new Error(`Unable to read allocation inputs: ${groupError?.message ?? teacherError?.message ?? previousError?.message}`);

  const groups = rows<Row>(groupRows);
  const teachers = rows<Row>(teacherRows);
  const groupIds = groups.map((group) => String(group.id));
  const teacherIds = teachers.map((teacher) => String(teacher.teacher_user_id));
  const [{ data: membershipRows, error: membershipError }, { data: preferenceRows, error: preferenceError }, { data: tagRows, error: tagError }] = await Promise.all([
    groupIds.length ? admin.from("group_members").select("group_id,student_user_id,student_records(cgpa,cgpa_verified),profiles!inner(full_name)").in("group_id", groupIds) : Promise.resolve({ data: [], error: null }),
    groupIds.length ? admin.from("preferences").select("group_id,teacher_user_id,rank").in("group_id", groupIds) : Promise.resolve({ data: [], error: null }),
    teacherIds.length ? admin.from("teacher_tags").select("teacher_user_id,tag_id").in("teacher_user_id", teacherIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (membershipError || preferenceError || tagError) throw new Error(`Unable to read allocation group details: ${membershipError?.message ?? preferenceError?.message ?? tagError?.message}`);

  const memberships = rows<Row>(membershipRows);
  const studentIds = [...new Set(memberships.map((member) => String(member.student_user_id)))];
  const { data: studentTagRows, error: studentTagError } = studentIds.length
    ? await admin.from("student_tags").select("student_user_id,tag_id").in("student_user_id", studentIds)
    : { data: [], error: null };
  if (studentTagError) throw new Error(`Unable to read student allocation tags: ${studentTagError.message}`);

  const studentTagsById = new Map<string, string[]>();
  for (const tag of rows<Row>(studentTagRows)) {
    const studentId = String(tag.student_user_id);
    studentTagsById.set(studentId, [...(studentTagsById.get(studentId) ?? []), String(tag.tag_id)]);
  }
  const teachersById = new Map(teachers.map((teacher) => [String(teacher.teacher_user_id), teacher]));
  const teacherTagsById = new Map<string, string[]>();
  for (const tag of rows<Row>(tagRows)) {
    const teacherId = String(tag.teacher_user_id);
    teacherTagsById.set(teacherId, [...(teacherTagsById.get(teacherId) ?? []), String(tag.tag_id)]);
  }
  const preferenceGroups = new Map<string, Array<{ teacherId: string; rank: number }>>();
  for (const preference of rows<Row>(preferenceRows)) {
    const groupId = String(preference.group_id);
    preferenceGroups.set(groupId, [...(preferenceGroups.get(groupId) ?? []), { teacherId: String(preference.teacher_user_id), rank: Number(preference.rank) }]);
  }
  const loadByTeacher = new Map<string, number>();
  for (const allocation of rows<Row>(previousRows)) {
    const run = allocation.allocation_runs as Row | Row[] | null;
    const runStatus = Array.isArray(run) ? run[0]?.status : run?.status;
    if (runStatus === "published" && allocation.teacher_user_id) {
      const id = String(allocation.teacher_user_id);
      loadByTeacher.set(id, (loadByTeacher.get(id) ?? 0) + 1);
    }
  }

  const groupNames = Object.fromEntries(groups.map((group) => [String(group.id), String(group.name)]));
  const teacherNames: Record<string, string> = {};
  const allocationTeachers: AllocationTeacher[] = teachers.map((teacher) => {
    const id = String(teacher.teacher_user_id);
    const profile = (teacher.teacher_profiles as Row | Row[] | null);
    const profileRow = Array.isArray(profile) ? profile[0] : profile;
    const nestedProfile = profileRow?.profiles as Row | Row[] | null;
    const userProfile = Array.isArray(nestedProfile) ? nestedProfile[0] : nestedProfile;
    teacherNames[id] = String(userProfile?.full_name ?? "Teacher");
    return { id, available: Boolean(teacher.available), capacity: Number(teacher.capacity), currentLoad: loadByTeacher.get(id) ?? 0, researchTagIds: teacherTagsById.get(id) ?? [] };
  });

  const allocationGroups: AllocationGroup[] = groups.map((group) => {
    const members = memberships.filter((member) => String(member.group_id) === String(group.id)).map((member) => {
      const studentRecord = member.student_records as Row | Row[] | null;
      const record = Array.isArray(studentRecord) ? studentRecord[0] : studentRecord;
      const profile = member.profiles as Row | Row[] | null;
      const userProfile = Array.isArray(profile) ? profile[0] : profile;
      return { userId: String(member.student_user_id), name: String(userProfile?.full_name ?? "Student"), cgpa: Number(record?.cgpa ?? 0), cgpaVerified: Boolean(record?.cgpa_verified) };
    });
    const tagSet = new Set(members.flatMap((member) => studentTagsById.get(member.userId) ?? []));
    return { id: String(group.id), members, preferences: (preferenceGroups.get(String(group.id)) ?? []).filter((preference) => teachersById.has(preference.teacherId)), preferenceSubmittedAt: group.preference_submitted_at ? String(group.preference_submitted_at) : null, researchTagIds: [...tagSet].sort() };
  });

  const freeCapacity = allocationTeachers.reduce((sum, teacher) => sum + (teacher.available ? Math.max(0, teacher.capacity - teacher.currentLoad) : 0), 0);
  return { sessionId, departmentId: String(session.department_id), rankingMethod, input: { rankingMethod, groups: allocationGroups, teachers: allocationTeachers }, groupNames, teacherNames, eligibleGroupCount: allocationGroups.length, freeCapacity };
}
