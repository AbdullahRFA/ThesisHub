"use client";
import { useState } from "react";
type Teacher = { user_id: string; full_name: string; email: string };
export function TeacherEnrolment({ sessionId, defaultCapacity, teachers, enrolledIds }: { sessionId: string; defaultCapacity: number; teachers: Teacher[]; enrolledIds: string[] }) {
  const [notice, setNotice] = useState("");
  async function submit(form: FormData) { const response = await fetch(`/api/sessions/${sessionId}/teachers`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ teacherUserId: form.get("teacherUserId"), capacity: Number(form.get("capacity")), available: true }) }); const result = await response.json(); setNotice(response.ok ? "Teacher added to portal." : result.error?.message ?? "Unable to add teacher."); }
  const available = teachers.filter((teacher) => !enrolledIds.includes(teacher.user_id));
  return <section className="mt-5 rounded-xl border bg-white p-6"><h2 className="text-xl font-semibold">Teachers</h2>{available.length ? <form action={submit} className="mt-3 flex flex-wrap items-end gap-3"><label className="text-sm">Teacher<select required name="teacherUserId" className="mt-1 block rounded border p-2">{available.map((teacher) => <option key={teacher.user_id} value={teacher.user_id}>{teacher.full_name} · {teacher.email}</option>)}</select></label><label className="text-sm">Capacity<input name="capacity" type="number" min="0" defaultValue={defaultCapacity} className="mt-1 block w-28 rounded border p-2" /></label><button className="rounded bg-blue-700 px-4 py-2 text-white">Add teacher</button></form> : <p className="mt-3 text-sm text-slate-600">All department teachers are already enrolled.</p>}{notice && <p role="status" className="mt-3 text-sm">{notice}</p>}</section>;
}
