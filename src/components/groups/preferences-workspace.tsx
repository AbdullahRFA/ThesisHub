"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Teacher = { userId: string; fullName: string; email: string; designation: string; capacity: number; available: boolean; researchAreas: string[] };
type PreferenceData = {
  group: { id: string; state: string; submittedAt: string | null };
  session: { minimumPreferences: number; preferenceDeadline: string | null; status: string; timezone: string };
  teachers: Teacher[];
  rankedTeacherIds: string[];
};

export function PreferencesWorkspace({ groupId, onSubmitted }: { groupId: string; onSubmitted: () => void }) {
  const [data, setData] = useState<PreferenceData | null>(null);
  const [order, setOrder] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const load = useCallback(async () => {
    const response = await fetch(`/api/groups/${groupId}/preferences`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message ?? "Unable to load teacher preferences.");
    const loaded = result.data as PreferenceData;
    setData(loaded);
    setOrder(loaded.rankedTeacherIds);
    setNow(Date.now());
  }, [groupId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load().catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Unable to load teacher preferences.")); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const teacherById = useMemo(() => new Map((data?.teachers ?? []).map((teacher) => [teacher.userId, teacher])), [data]);
  const availableCount = data?.teachers.filter((teacher) => teacher.available).length ?? 0;
  const effectiveMinimum = Math.min(data?.session.minimumPreferences ?? 0, availableCount);
  const deadlinePassed = !!now && !!data?.session.preferenceDeadline && Date.parse(data.session.preferenceDeadline) <= now;
  const editable = data?.session.status === "open" && !deadlinePassed && (data.group.state === "pending" || data.group.state === "active");
  const remaining = (data?.teachers ?? []).filter((teacher) => teacher.available && !order.includes(teacher.userId));

  function move(index: number, delta: number) {
    const destination = index + delta;
    if (destination < 0 || destination >= order.length) return;
    const next = [...order];
    [next[index], next[destination]] = [next[destination], next[index]];
    setOrder(next);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || order.length < effectiveMinimum) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(`/api/groups/${groupId}/preferences`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ teacherUserIds: order }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Preferences could not be submitted.");
      setNotice("Your ranked preferences have been submitted and your group is Active.");
      await load();
      onSubmitted();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Preferences could not be submitted."); }
    finally { setBusy(false); }
  }

  function formatDate(value: string | null) {
    return value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: data?.session.timezone }).format(new Date(value)) : "No deadline set";
  }

  return <section className="mt-6 rounded-xl border bg-white p-6" aria-labelledby="preferences-heading">
    <h2 id="preferences-heading" className="text-xl font-semibold">Rank supervisor preferences</h2>
    <p className="mt-2 text-sm text-slate-600">Choose available teachers and order them from your first choice onward. Minimum: {effectiveMinimum}. Deadline ({data?.session.timezone ?? "department time"}): {data ? formatDate(data.session.preferenceDeadline) : "Loading…"}</p>
    {data?.group.submittedAt && <p className="mt-2 text-sm text-slate-700">Last submitted: {formatDate(data.group.submittedAt)}. You can edit and resubmit until the deadline.</p>}
    {notice && <p role="status" aria-live="polite" className="mt-3 text-sm text-slate-700">{notice}</p>}
    {data && <form onSubmit={(event) => void submit(event)}>
      <fieldset disabled={!editable || busy} className="mt-4 min-w-0">
        <legend className="font-semibold">Your ranking</legend>
        {order.length === 0 && <p className="mt-2 text-sm text-slate-600">No teachers ranked yet. {remaining.length === 0 ? "There are no available teachers." : "Add teachers from the list below."}</p>}
        <ol aria-label="Ranked teachers, first choice first" className="mt-2 space-y-3">
          {order.map((id, index) => {
            const teacher = teacherById.get(id);
            if (!teacher) return null;
            return <li key={id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="font-semibold">{index + 1}. {teacher.fullName}</p><p className="text-sm text-slate-600">{teacher.designation || "Teacher"} · {teacher.email} · capacity {teacher.capacity}{!teacher.available && " · currently unavailable"}</p><p className="text-sm text-slate-600">Research areas: {teacher.researchAreas.length ? teacher.researchAreas.join(", ") : "Not listed"}</p>{!teacher.available && <p className="text-sm font-medium text-amber-800">Remove this choice before resubmitting; this teacher is no longer available.</p>}</div>
                <div className="flex gap-2"><button type="button" aria-label={`Move ${teacher.fullName} up`} disabled={index === 0} onClick={() => move(index, -1)} className="min-h-10 rounded border px-3 disabled:opacity-40">Move up</button><button type="button" aria-label={`Move ${teacher.fullName} down`} disabled={index === order.length - 1} onClick={() => move(index, 1)} className="min-h-10 rounded border px-3 disabled:opacity-40">Move down</button><button type="button" aria-label={`Remove ${teacher.fullName}`} onClick={() => setOrder((current) => current.filter((entry) => entry !== id))} className="min-h-10 rounded border px-3 text-red-700">Remove</button></div>
              </div>
            </li>;
          })}
        </ol>
        {remaining.length > 0 && <div className="mt-4"><label htmlFor="add-preference" className="mb-1 block text-sm font-medium">Add an available teacher</label><select id="add-preference" defaultValue="" onChange={(event) => { if (event.target.value) setOrder((current) => [...current, event.target.value]); event.target.value = ""; }} className="min-h-10 max-w-full rounded border px-3"><option value="">Select teacher to add</option>{remaining.map((teacher) => <option key={teacher.userId} value={teacher.userId}>{teacher.fullName} · {teacher.designation || "Teacher"} · capacity {teacher.capacity} · {teacher.researchAreas.join(", ") || "No research areas listed"}</option>)}</select></div>}
        {!editable && <p className="mt-4 text-sm font-medium text-amber-800">{deadlinePassed ? "The preference deadline has passed; this list is locked." : "Preferences are locked while this portal is not open."}</p>}
        <button type="submit" disabled={busy || !editable || order.length < effectiveMinimum} className="mt-4 min-h-10 rounded bg-blue-700 px-4 font-semibold text-white disabled:opacity-50">{busy ? "Submitting…" : data.group.submittedAt ? "Save ranked preferences" : "Submit preferences"}</button>
        {order.length < effectiveMinimum && <p className="mt-2 text-sm text-red-700">Rank at least {effectiveMinimum} {effectiveMinimum === 1 ? "teacher" : "teachers"} to submit.</p>}
      </fieldset>
    </form>}
  </section>;
}
