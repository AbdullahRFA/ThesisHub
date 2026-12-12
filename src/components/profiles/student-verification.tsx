"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type Student = { user_id: string; student_id: string; registration_number: string; batch: string; cgpa: number | null; cgpa_verified: boolean; profile: { full_name: string; email: string } | null };

export function StudentVerification() {
  const [students, setStudents] = useState<Student[]>([]);
  const [values, setValues] = useState<Record<string, { cgpa: string; reason: string }>>({});
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/students", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message ?? "Unable to load student records.");
    setStudents(result.data);
    setValues(Object.fromEntries(result.data.map((student: Student) => [student.user_id, { cgpa: String(student.cgpa ?? ""), reason: "" }])));
  }, []);
  useEffect(() => { void Promise.resolve().then(load).catch((error: Error) => setMessage(error.message)); }, [load]);

  async function verify(event: FormEvent<HTMLFormElement>, student: Student) {
    event.preventDefault(); setMessage("");
    const input = values[student.user_id];
    const response = await fetch(`/api/students/${student.user_id}/cgpa`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cgpa: Number(input.cgpa), reason: input.reason }) });
    const result = await response.json();
    if (!response.ok) { setMessage(result.error?.message ?? "Verification failed."); return; }
    setMessage(`CGPA saved for ${student.profile?.full_name ?? student.student_id}.`);
    await load();
  }

  return <section className="mx-auto max-w-6xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-semibold">Student CGPA records</h1><p className="mt-1 text-sm text-slate-600">Only verified CGPA values are used for allocation. Every change requires a reason and is audited.</p></div><a href="/chairman/students/import" className="rounded-md border px-3 py-2 text-sm font-medium">Import CSV</a></div>
    {message && <p role="status" className="mt-4 text-sm">{message}</p>}
    <div className="mt-5 divide-y">{students.map((student) => <form key={student.user_id} onSubmit={(event) => verify(event, student)} className="grid gap-3 py-4 md:grid-cols-[1.2fr_1fr_1fr_140px_1.4fr_auto] md:items-end">
      <div><p className="font-medium">{student.profile?.full_name || student.student_id}</p><p className="text-xs text-slate-500">{student.profile?.email}</p></div>
      <Field label="Student ID" value={student.student_id} />
      <Field label="Registration" value={student.registration_number} />
      <label className="text-xs text-slate-600">CGPA<input required type="number" min="0" max="4" step="0.01" value={values[student.user_id]?.cgpa ?? ""} onChange={(event) => setValues((current) => ({ ...current, [student.user_id]: { ...current[student.user_id], cgpa: event.target.value } }))} className="mt-1 w-full rounded border px-2 py-2 text-sm" /></label>
      <label className="text-xs text-slate-600">Reason<input required maxLength={500} value={values[student.user_id]?.reason ?? ""} onChange={(event) => setValues((current) => ({ ...current, [student.user_id]: { ...current[student.user_id], reason: event.target.value } }))} className="mt-1 w-full rounded border px-2 py-2 text-sm" placeholder="Official transcript checked" /></label>
      <button className="rounded-md bg-blue-700 px-3 py-2 text-sm font-medium text-white">{student.cgpa_verified ? "Update" : "Verify"}</button>
      <p className="text-xs text-slate-500 md:col-span-full">{student.cgpa_verified ? `Verified CGPA: ${student.cgpa}` : "Not verified"}</p>
    </form>)}</div>
    {!students.length && <p className="mt-5 text-sm text-slate-500">No imported student records.</p>}
  </section>;
}

function Field({ label, value }: { label: string; value: string }) { return <div className="text-xs text-slate-600">{label}<p className="mt-1 rounded bg-slate-50 px-2 py-2 text-sm text-slate-900">{value}</p></div>; }
