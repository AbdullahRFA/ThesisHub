"use client";

import { useCallback, useEffect, useState } from "react";

type Teacher = { user_id: string; full_name: string; available: boolean };
type Allocation = {
  id: string; group_id: string; teacher_user_id: string | null; teacher_name: string | null;
  reason: Record<string, unknown>; override_reason: string | null; groups: { name: string; state: string };
};
type Run = { id: string; status: string; started_at: string; failure: string | null };

function reasonLabel(reason: Record<string, unknown>, overrideReason: string | null) {
  if (overrideReason) return `Chairman override: ${overrideReason}`;
  switch (reason.code) {
    case "preference": return `Preference rank ${reason.rank}`;
    case "load_ratio_fallback": return "Assigned by load ratio and research tag match";
    case "no_preferences_load_ratio": return "No preferences; assigned by load ratio";
    case "unallocated_no_capacity": return "Unallocated: no capacity remained";
    default: return "Allocation reason recorded";
  }
}

export function AllocationWorkspace({ sessionId, teachers }: { sessionId: string; teachers: Teacher[] }) {
  const [runs, setRuns] = useState<Run[]>([]);
  const [runId, setRunId] = useState("");
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const loadRuns = useCallback(async (preferredId?: string) => {
    const response = await fetch(`/api/allocations/runs?sessionId=${sessionId}`);
    const result = await response.json();
    if (!response.ok) { setNotice(result.error?.message ?? "Unable to load allocation runs."); return; }
    const list = result.data as Run[];
    setRuns(list);
    const nextId = preferredId ?? list[0]?.id ?? "";
    setRunId(nextId);
    if (nextId) {
      const detailResponse = await fetch(`/api/allocations/runs/${nextId}`);
      const detail = await detailResponse.json();
      if (detailResponse.ok) setAllocations(detail.data.allocations as Allocation[]);
    } else setAllocations([]);
  }, [sessionId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadRuns().catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Unable to load allocation runs.")); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadRuns]);

  async function startRun() {
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/allocations/runs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId }) });
      const result = await response.json();
      if (!response.ok) {
        const names = result.error?.details?.blockingNames as string[] | undefined;
        setNotice(names?.length ? `${result.error.message} Unverified: ${names.join(", ")}.` : result.error?.message ?? "Unable to run allocation.");
        await loadRuns();
      } else {
        setNotice(`Draft ready. ${result.data.eligibleGroupCount} groups, ${result.data.availableCapacity} available slots${result.data.shortage ? `, shortage of ${result.data.shortage}` : ""}.`);
        await loadRuns(result.data.runId);
      }
    } finally { setBusy(false); }
  }

  async function runAction(action: "publish" | "discard") {
    if (!runId) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch(`/api/allocations/runs/${runId}${action === "publish" ? "/publish" : ""}`, { method: action === "publish" ? "POST" : "DELETE" });
      const result = await response.json();
      setNotice(response.ok ? `Allocation ${action === "publish" ? "published" : "discarded"}.` : result.error?.message ?? `Unable to ${action} allocation.`);
      await loadRuns(runId);
    } finally { setBusy(false); }
  }

  async function override(form: FormData, allocation: Allocation) {
    const response = await fetch(`/api/allocations/runs/${runId}/override`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ groupId: allocation.group_id, teacherId: form.get(`teacher-${allocation.group_id}`) || null, reason: form.get(`reason-${allocation.group_id}`) }) });
    const result = await response.json();
    setNotice(response.ok ? "Assignment override saved." : result.error?.message ?? "Unable to override assignment.");
    if (response.ok) await loadRuns(runId);
  }

  const selectedRun = runs.find((run) => run.id === runId);
  const canEdit = selectedRun?.status === "draft" || selectedRun?.status === "published";
  return <section className="mt-5 rounded-xl border bg-white p-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Supervisor allocation</h2><p className="text-sm text-slate-600">Review draft assignments before publishing.</p></div><button type="button" disabled={busy} onClick={() => void startRun()} className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50">Run allocation</button></div>
    {runs.length > 0 && <label className="mt-4 block text-sm">Allocation run<select className="mt-1 block rounded border p-2" value={runId} onChange={(event) => void loadRuns(event.target.value)}>{runs.map((run) => <option key={run.id} value={run.id}>{run.status} · {new Date(run.started_at).toLocaleString()}</option>)}</select></label>}
    {selectedRun?.failure && <p className="mt-3 text-sm text-red-700">{selectedRun.failure}</p>}
    {allocations.length > 0 && <ul className="mt-4 divide-y">{allocations.map((allocation) => <li key={allocation.id} className="py-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{allocation.groups.name}</h3><p className="mt-1 text-sm">{allocation.teacher_name ?? "Unallocated"}</p><p className="text-sm text-slate-600">{reasonLabel(allocation.reason, allocation.override_reason)}</p></div>{canEdit && <form action={(form) => void override(form, allocation)} className="flex flex-wrap items-end gap-2"><label className="text-xs">Supervisor<select className="mt-1 block rounded border p-2 text-sm" name={`teacher-${allocation.group_id}`} defaultValue={allocation.teacher_user_id ?? ""}><option value="">Unallocated</option>{teachers.filter((teacher) => teacher.available).map((teacher) => <option key={teacher.user_id} value={teacher.user_id}>{teacher.full_name}</option>)}</select></label><label className="text-xs">Reason<input className="mt-1 block rounded border p-2 text-sm" required minLength={1} maxLength={1000} name={`reason-${allocation.group_id}`} /></label><button className="rounded border px-3 py-2 text-sm">Override</button></form>}</div></li>)}</ul>}
    {selectedRun?.status === "draft" && <div className="mt-4 flex gap-2"><button type="button" disabled={busy} onClick={() => void runAction("publish")} className="rounded bg-green-700 px-4 py-2 text-white">Publish allocation</button><button type="button" disabled={busy} onClick={() => void runAction("discard")} className="rounded border px-4 py-2">Discard draft</button></div>}
    {notice && <p role="status" className="mt-3 text-sm text-slate-700">{notice}</p>}
  </section>;
}
