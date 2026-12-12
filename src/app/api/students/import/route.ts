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
    const emailRows = await readChunks(emails, (chunk) => admin.from("profiles").select("user_id,email").in("email", chunk));
    const profileByEmail = new Map(emailRows.map((profile) => [profile.email.toLowerCase(), profile.user_id]));
    const studentIds = [...profileByEmail.values()];
    const studentRoles = await readChunks(studentIds, (chunk) => admin.from("user_roles").select("user_id").eq("role", "student").in("user_id", chunk));
    const studentUserIds = new Set(studentRoles.map((row) => row.user_id));
    const [emailMatches, idMatches, registrationMatches] = await Promise.all([
      readChunks(emails, (chunk) => admin.from("student_records").select("user_id,email,department_id,student_id,registration_number,cgpa,cgpa_verified").in("email", chunk)),
      readChunks(valid.map(({ data }) => data.student_id), (chunk) => admin.from("student_records").select("user_id,email,department_id,student_id,registration_number,cgpa,cgpa_verified").in("student_id", chunk)),
      readChunks(valid.map(({ data }) => data.registration_number), (chunk) => admin.from("student_records").select("user_id,email,department_id,student_id,registration_number,cgpa,cgpa_verified").in("registration_number", chunk)),
    ]);
    const uniqueRecords = new Map([...emailMatches, ...idMatches, ...registrationMatches].map((record) => [record.email, record]));
    const existingRecords = [...uniqueRecords.values()];
    const existingByEmail = new Map(existingRecords.map((record) => [record.email.toLowerCase(), record]));
    const existingStudentId = new Map(existingRecords.map((record) => [record.student_id, record]));
    const existingRegistration = new Map(existingRecords.map((record) => [record.registration_number, record]));
    const prepared: Array<{ line: number; row: { user_id: string | null; email: string; department_id: string; student_id: string; registration_number: string; batch: string; cgpa: number } }> = [];
    const importedAccounts = new Set<string>();
    for (const item of valid) {
      const userId = profileByEmail.get(item.data.email);
      if (userId && !studentUserIds.has(userId)) { errors.push({ line: item.line, message: "Email belongs to an account that is not a Student." }); continue; }
      if (userId && importedAccounts.has(userId)) { errors.push({ line: item.line, message: "This account appears more than once in the import." }); continue; }
      if (userId) importedAccounts.add(userId);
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

async function readChunks<T>(values: string[], query: (chunk: string[]) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const result: T[] = [];
  for (let index = 0; index < values.length; index += 400) {
    const { data, error } = await query(values.slice(index, index + 400));
    if (error) throw error;
    result.push(...(data ?? []));
  }
  return result;
}
