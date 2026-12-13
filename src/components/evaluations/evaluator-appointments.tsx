"use client";

import { useState } from "react";

type Criterion = { name: string; marks: number };
type Teacher = { id: string; name: string; available: boolean };
type Group = { id: string; name: string; supervisorId: string; assignments: Record<string, string[]> };
type Mode = "supervisor" | "others" | "both";

export function EvaluatorAppointments({
  sessionId,
  criteria,
  groups,
  teachers,
  modes,
}: {
  sessionId: string;
  criteria: Criterion[];
  groups: Group[];
  teachers: Teacher[];
  modes: Record<string, Mode>;
}) {
  const [values, setValues] = useState(() => Object.fromEntries(groups.map((group) => [group.id, group.assignments])));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function selected(groupId: string, criterion: string): string[] {
    return values[groupId]?.[criterion] ?? [];
  }

  function update(groupId: string, criterion: string, teacherId: string, checked: boolean) {
    setValues((current) => {
      const next = { ...current, [groupId]: { ...current[groupId] } };
      const teacherIds = new Set(next[groupId][criterion] ?? []);
      if (checked) teacherIds.add(teacherId); else teacherIds.delete(teacherId);
      next[groupId][criterion] = [...teacherIds];
      return next;
    });
  }

  async function save(group: Group, criterion: string) {
    const teacherUserIds = selected(group.id, criterion);
    if (teacherUserIds.length === 0) { setMessage("Select at least one evaluator for each criterion."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/sessions/${sessionId}/evaluators`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignments: [{ groupId: group.id, criterion, teacherUserIds }] }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to save evaluator appointments.");
      setMessage(`Evaluators saved for ${group.name} · ${criterion}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save evaluator appointments.");
    } finally { setBusy(false); }
  }

  return <section className="mt-6 rounded-lg border border-slate-200 p-4">
    <h2 className="text-lg font-semibold">Evaluator appointments</h2>
    <p className="mt-1 text-sm text-slate-600">Choose evaluators for each criterion after a group has a published supervisor.</p>
    {groups.length ? <div className="mt-3 space-y-4">{groups.map((group) => <article key={group.id} className="rounded border p-3">
      <h3 className="font-medium">{group.name}</h3>
      <div className="mt-3 space-y-4">{criteria.map((criterion) => {
        const mode = modes[criterion.name];
        const options = teachers.filter((teacher) => teacher.available && (mode === "both" || (mode === "supervisor" && teacher.id === group.supervisorId) || (mode === "others" && teacher.id !== group.supervisorId)));
        return <fieldset key={criterion.name} className="border-t pt-3">
          <legend className="text-sm font-semibold">{criterion.name} ({criterion.marks} marks) · {mode ?? "mode not configured"}</legend>
          {options.length ? <div className="mt-2 flex flex-wrap gap-3">{options.map((teacher) => <label key={teacher.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={selected(group.id, criterion.name).includes(teacher.id)} onChange={(event) => update(group.id, criterion.name, teacher.id, event.target.checked)} />{teacher.name}{teacher.id === group.supervisorId ? " (supervisor)" : ""}
          </label>)}</div> : <p className="mt-2 text-sm text-amber-800">No available teacher matches this evaluator mode.</p>}
          <button type="button" onClick={() => void save(group, criterion.name)} disabled={busy || !mode || options.length === 0} className="mt-2 rounded border px-3 py-1.5 text-sm disabled:opacity-50">Save appointments</button>
        </fieldset>;
      })}</div>
    </article>)}</div> : <p className="mt-2 text-sm text-slate-600">Evaluator appointments become available when allocations have been published.</p>}
    {message && <p role="status" className="mt-3 text-sm">{message}</p>}
  </section>;
}
