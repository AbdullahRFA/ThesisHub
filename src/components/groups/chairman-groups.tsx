"use client";

import { useCallback, useEffect, useState } from "react";

type Profile = { full_name: string; email: string };
type Group = { id: string; name: string; state: string };
type Member = { group_id: string; student_user_id: string; profiles: Profile };
type Student = { userId: string; profile: Profile };
type Data = { groups: Group[]; members: Member[]; eligibleStudents: Student[] };

export function ChairmanGroups({ sessionId }: { sessionId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [selected, setSelected] = useState("");
  const [studentId, setStudentId] = useState("");
  const [action, setAction] = useState<"add" | "remove">("add");
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch(`/api/groups?sessionId=${sessionId}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message ?? "Unable to load groups.");
    setData(result.data as Data);
    setSelected((current) => current || result.data.groups[0]?.id || "");
  }, [sessionId]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void load().catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Unable to load groups.")); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const group = data?.groups.find((item) => item.id === selected);
  const groupMembers = data?.members.filter((member) => member.group_id === selected) ?? [];
  const choices = action === "add" ? data?.eligibleStudents ?? [] : groupMembers.map((member) => ({ userId: member.student_user_id, profile: member.profiles }));

  async function changeMembership(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || !studentId) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/groups/${selected}/members/${studentId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, reason }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to change membership.");
      setNotice("Membership updated and recorded."); setReason(""); setStudentId(""); await load();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to change membership."); }
    finally { setBusy(false); }
  }

  return <section className="mt-6 rounded-xl border bg-white p-6">
    <h2 className="text-xl font-semibold">Group membership</h2>
    <p className="mt-1 text-sm text-slate-600">Changes are audited and notify the affected students. A reason is required.</p>
    {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}
    {!data?.groups.length && <p className="mt-4 text-sm text-slate-600">No groups have been created in this portal.</p>}
    {!!data?.groups.length && <>
      <label className="mt-4 block text-sm font-medium" htmlFor="group-select">Group</label>
      <select id="group-select" className="mt-1 min-h-10 w-full rounded border px-3" value={selected} onChange={(event) => { setSelected(event.target.value); setStudentId(""); }}>
        {data.groups.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.state}</option>)}
      </select>
      <ul className="mt-3 divide-y rounded-lg border">{groupMembers.map((member) => <li key={member.student_user_id} className="px-3 py-2">{member.profiles.full_name || member.profiles.email} · {member.profiles.email}</li>)}</ul>
      {group && <form className="mt-4 grid gap-3" onSubmit={changeMembership}>
        <label className="text-sm font-medium" htmlFor="membership-action">Change</label>
        <select id="membership-action" className="min-h-10 rounded border px-3" value={action} onChange={(event) => { const next = event.target.value as "add" | "remove"; setAction(next); setStudentId(""); }}><option value="add">Add portal student</option><option value="remove">Remove current member</option></select>
        <label className="text-sm font-medium" htmlFor="membership-student">Student</label>
        <select id="membership-student" className="min-h-10 rounded border px-3" required value={studentId} onChange={(event) => setStudentId(event.target.value)}><option value="">Choose a student</option>{choices.map((student) => <option key={student.userId} value={student.userId}>{student.profile.full_name || student.profile.email} · {student.profile.email}</option>)}</select>
        <label className="text-sm font-medium" htmlFor="membership-reason">Reason</label>
        <textarea id="membership-reason" required minLength={5} maxLength={500} className="rounded border p-3" value={reason} onChange={(event) => setReason(event.target.value)} />
        <button disabled={busy || !studentId} className="min-h-10 rounded bg-blue-700 px-4 font-semibold text-white disabled:opacity-50">Save membership change</button>
      </form>}
    </>}
  </section>;
}
