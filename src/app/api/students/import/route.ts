import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { parseCsv } from "@/lib/profiles/csv";

const importSchema = z.object({ departmentId: z.string().uuid().optional(), csv: z.string().min(1).max(1_000_000) });
const headers = ["student_id", "registration_number", "email", "batch", "cgpa"];
const rowSchema = z.object({
  student_id: z.string().trim().min(1).max(80),
  registration_number: z.string().trim().min(1).max(80),
  email: z.string().trim().email().transform((email) => email.toLowerCase()),
  batch: z.string().trim().min(1).max(80),
  cgpa: z.string().trim().min(1).regex(/^\d+(\.\d+)?$/).transform(Number).pipe(z.number().min(0).max(4)),
});

export async function POST(request: Request) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    await enforceRateLimit(request, { scope: "students.import", maxRequests: 10, windowSeconds: 900, userId: actor.user.id });
    const input = await parseJson(request, importSchema);
    const isSuperAdmin = actor.roles.some(({ role }) => role === "super_admin");
    const departmentId = isSuperAdmin ? input.departmentId : actor.roles.find(({ role }) => role === "chairman")?.departmentId;
    if (!departmentId) throw new ApiError(400, "bad_request", "Choose a department for this import.");

    let rows: string[][];
    try { rows = parseCsv(input.csv); }
    catch (error) { throw new ApiError(400, "bad_request", error instanceof Error ? error.message : "Invalid CSV."); }
    const header = rows.shift()?.map((value) => value.toLowerCase());
    if (!header || header.join(",") !== headers.join(",")) {
      throw new ApiError(400, "bad_request", `CSV header must be exactly: ${headers.join(",")}.`);
    }
    if (!rows.length) throw new ApiError(400, "bad_request", "The CSV contains no student rows.");

    const valid: Array<{ line: number; data: z.infer<typeof rowSchema> }> = [];
    const errors: Array<{ line: number; message: string }> = [];
    const seenIds = new Set<string>();
    const seenRegs = new Set<string>();
    const seenEmails = new Set<string>();
    rows.forEach((cells, index) => {
      const line = index + 2;
      if (cells.length !== headers.length) { errors.push({ line, message: `Expected ${headers.length} columns; found ${cells.length}.` }); return; }
      const parsed = rowSchema.safeParse(Object.fromEntries(headers.map((key, column) => [key, cells[column]])));
      if (!parsed.success) { errors.push({ line, message: parsed.error.issues.map((issue) => `${String(issue.path[0])}: ${issue.message}`).join("; ") }); return; }
      const item = parsed.data;
      const dupes: string[] = [];
      if (seenIds.has(item.student_id)) dupes.push("duplicate student_id in file");
      if (seenRegs.has(item.registration_number)) dupes.push("duplicate registration_number in file");
      if (seenEmails.has(item.email)) dupes.push("duplicate email in file");
      seenIds.add(item.student_id); seenRegs.add(item.registration_number); seenEmails.add(item.email);
      if (dupes.length) errors.push({ line, message: dupes.join(", ") });
      else valid.push({ line, data: item });
    });

    const admin = getSupabaseAdminClient();
    const emails = valid.map(({ data }) => data.email);
    const [{ data: profiles, error: profilesError }, { data: existingRecords, error: existingError }] = await Promise.all([
      admin.from("profiles").select("user_id,email").in("email", emails),
      admin.from("student_records").select("user_id,email,department_id,student_id,registration_number,cgpa,cgpa_verified"),
    ]);
    if (profilesError || existingError) throw profilesError ?? existingError;
    const profileByEmail = new Map((profiles ?? []).map((profile) => [profile.email.toLowerCase(), profile.user_id]));
    const studentIds = [...profileByEmail.values()];
    const { data: studentRoles, error: rolesError } = studentIds.length
      ? await admin.from("user_roles").select("user_id").eq("role", "student").in("user_id", studentIds)
      : { data: [], error: null };
    if (rolesError) throw rolesError;
    const studentUserIds = new Set((studentRoles ?? []).map((row) => row.user_id));
    const existingByEmail = new Map((existingRecords ?? []).map((record) => [record.email.toLowerCase(), record]));
    const existingStudentId = new Map((existingRecords ?? []).map((record) => [record.student_id, record]));
    const existingRegistration = new Map((existingRecords ?? []).map((record) => [record.registration_number, record]));
    const prepared: Array<{ line: number; row: { user_id: string | null; email: string; department_id: string; student_id: string; registration_number: string; batch: string; cgpa: number } }> = [];
    for (const item of valid) {
      const userId = profileByEmail.get(item.data.email);
      if (userId && !studentUserIds.has(userId)) { errors.push({ line: item.line, message: "Email belongs to an account that is not a Student." }); continue; }
      const existingRecord = existingByEmail.get(item.data.email);
      if (existingRecord?.user_id && userId && existingRecord.user_id !== userId) {
        errors.push({ line: item.line, message: "This official student record is already linked to another account." }); continue;
      }
      const priorStudentRecord = existingStudentId.get(item.data.student_id);
      const priorRegistrationRecord = existingRegistration.get(item.data.registration_number);
      if (priorStudentRecord && priorStudentRecord.email.toLowerCase() !== item.data.email) errors.push({ line: item.line, message: "student_id is already assigned to another student." });
      if (priorRegistrationRecord && priorRegistrationRecord.email.toLowerCase() !== item.data.email) errors.push({ line: item.line, message: "registration_number is already assigned to another student." });
      const oldRecord = existingByEmail.get(item.data.email);
      if (oldRecord && oldRecord.department_id !== departmentId) errors.push({ line: item.line, message: "Student already has an official record in another department." });
      prepared.push({ line: item.line, row: { user_id: userId ?? null, department_id: departmentId, ...item.data } });
    }
    if (errors.length) return NextResponse.json({ imported: 0, errors }, { status: 400 });

    const { error: saveError } = await admin.from("student_records").upsert(prepared.map(({ row }) => ({
      ...row, cgpa_verified: true, cgpa_verified_at: new Date().toISOString(), cgpa_verified_by: actor.user.id,
    })), { onConflict: "email" });
    if (saveError) throw new ApiError(409, "conflict", "Import was not applied because one or more student IDs or registration numbers conflict.");
    for (const { row } of prepared) {
      const old = existingByEmail.get(row.email);
      if (old?.cgpa !== row.cgpa || !old?.cgpa_verified) {
        await audit({ departmentId, actorId: actor.user.id, action: old ? "student.cgpa_changed" : "student.cgpa_verified", recordType: "student_record", recordId: row.user_id, oldValue: old ? { cgpa: old.cgpa, verified: old.cgpa_verified } : null, newValue: { cgpa: row.cgpa, verified: true, studentId: row.student_id }, reason: "Official CSV import" });
      }
    }
    return NextResponse.json({ imported: prepared.length, errors: [] });
  } catch (error) { return apiErrorResponse(error); }
}
