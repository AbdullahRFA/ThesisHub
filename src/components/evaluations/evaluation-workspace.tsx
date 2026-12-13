"use client";

import { useCallback, useEffect, useState } from "react";
import { formatMark } from "@/lib/evaluations/format";

type Evaluation = { id: string; assignment_id: string; criterion: string; student_user_id: string | null; mark: number; feedback: string | null; status: "draft" | "published" | "amended" };
type Assignment = { id: string; criterion: string; evaluator_user_id: string };
type Member = { userId: string; name: string };
type PublishedResult = { criterion_averages: Record<string, number>; total: number; status: "published" | "amended"; published_at: string };
type EvaluationData = {
  data: Evaluation[];
  results: PublishedResult[];
  assignments: Assignment[];
  myAssignments: Assignment[];
  members: Member[];
  canMark: boolean;
  group: { id: string; name: string };
  session: { marking_mode: "individual" | "group"; rubric: Array<{ name: string; marks: number }> };
};

export function EvaluationWorkspace({ groupId, timezone = "Asia/Dhaka" }: { groupId: string; timezone?: string }) {
  const [result, setResult] = useState<EvaluationData | null>(null);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const response = await fetch(`/api/evaluations?groupId=${groupId}`, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error?.message ?? "Unable to load evaluations.");
    setResult(payload);
    setMarks(Object.fromEntries(payload.data.map((item: Evaluation) => [key(item.assignment_id, item.student_user_id), String(item.mark)])));
    setFeedback(Object.fromEntries(payload.data.map((item: Evaluation) => [key(item.assignment_id, item.student_user_id), item.feedback ?? ""])));
  }, [groupId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load().catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Unable to load evaluations.")); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function save(assignment: Assignment, studentUserId: string | null) {
    if (!result) return;
    const targetKey = key(assignment.id, studentUserId);
    const old = result.data.find((item) => item.assignment_id === assignment.id && item.student_user_id === studentUserId);
    const reason = old && old.status !== "draft" ? window.prompt("Enter a reason for changing this published mark:") : undefined;
    if (old && old.status !== "draft" && !reason?.trim()) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/evaluations", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupId, criterion: assignment.criterion, studentUserId, mark: Number(marks[targetKey]), feedback: feedback[targetKey] || null, ...(reason ? { reason } : {}) }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "Unable to save the mark.");
      await load(); setMessage("Mark saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save the mark.");
    } finally { setBusy(false); }
  }

  if (!result) return <section className="mt-4 rounded-lg border border-slate-200 p-4"><h3 className="font-semibold">Evaluation</h3><p className="mt-2 text-sm text-slate-600">{message || "Loading evaluation…"}</p></section>;
  if (!result.canMark) {
    const published = result.results[0];
    return <section className="mt-5 rounded-xl border bg-white p-5" aria-label="Published final marks">
      <h2 className="text-xl font-semibold">Final marks</h2>
      {published ? <>
        <p className="mt-1 text-sm text-slate-600">{published.status === "amended" ? "Amended" : "Published"} · {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(new Date(published.published_at))} ({timezone})</p>
        <dl className="mt-3 divide-y">{Object.entries(published.criterion_averages).map(([criterion, mark]) => <div key={criterion} className="flex justify-between py-2"><dt>{criterion}</dt><dd className="font-medium">{formatMark(mark)}</dd></div>)}</dl>
        <p className="mt-3 border-t pt-3 text-right font-semibold">Total out of 100: {formatMark(published.total)}</p>
      </> : <p className="mt-2 text-sm text-slate-600">Final marks have not been published yet.</p>}
    </section>;
  }
  return <section className="mt-4 rounded-lg border border-slate-200 p-4" aria-label={`Evaluations for ${result.group.name}`}>
    <h3 className="font-semibold">Evaluation · {result.group.name}</h3>
    {result.myAssignments.map((assignment) => {
      const targets = result.session.marking_mode === "group" ? [{ userId: null, name: "Shared group mark" }] : result.members;
      return <article key={assignment.id} className="mt-3 border-t pt-3">
        <h4 className="font-medium">{assignment.criterion}{result.myAssignments.filter((item) => item.criterion === assignment.criterion).length > 1 ? " · your mark" : ""}</h4>
        {targets.map((target) => {
          const targetKey = key(assignment.id, target.userId);
          const old = result.data.find((item) => item.assignment_id === assignment.id && item.student_user_id === target.userId);
          return <div key={targetKey} className="mt-2 grid gap-2 rounded border p-3 sm:grid-cols-[1fr_8rem_auto] sm:items-end">
            <p className="text-sm">{target.name}{old ? ` · ${old.status}` : " · not marked"}</p>
            <label className="grid gap-1 text-sm">Mark (out of {result.session.rubric.find((item) => item.name === assignment.criterion)?.marks ?? 100})<input type="number" min="0" max={result.session.rubric.find((item) => item.name === assignment.criterion)?.marks ?? 100} step="any" value={marks[targetKey] ?? ""} onChange={(event) => setMarks((current) => ({ ...current, [targetKey]: event.target.value }))} className="rounded border px-2 py-1" /></label>
            <button type="button" disabled={busy || marks[targetKey] === undefined || marks[targetKey] === ""} onClick={() => void save(assignment, target.userId)} className="rounded border px-3 py-1.5 text-sm disabled:opacity-50">Save draft / amend</button>
            <label className="grid gap-1 text-sm sm:col-span-3">Feedback<textarea maxLength={4000} value={feedback[targetKey] ?? ""} onChange={(event) => setFeedback((current) => ({ ...current, [targetKey]: event.target.value }))} className="rounded border px-2 py-1" /></label>
          </div>;
        })}
      </article>;
    })}
    {message && <p role="status" className="mt-3 text-sm">{message}</p>}
  </section>;
}

function key(assignmentId: string, studentUserId: string | null) {
  return `${assignmentId}:${studentUserId ?? "group"}`;
}
