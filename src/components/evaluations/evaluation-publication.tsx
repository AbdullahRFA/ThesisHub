"use client";

import { useEffect, useState } from "react";
import { formatMark } from "@/lib/evaluations/format";

type Group = { id: string; name: string; state: string };
type Result = { student_user_id: string; criterion_averages: Record<string, number | string>; total: number | string; status: "published" | "amended" };
type Member = { userId: string; name: string };

export function EvaluationPublication({ groups }: { groups: Group[] }) {
  const [results, setResults] = useState<Record<string, Result[]>>({});
  const [studentNames, setStudentNames] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all(groups.filter((group) => group.state === "completed").map(async (group) => {
      const response = await fetch(`/api/evaluations?groupId=${group.id}`, { cache: "no-store" });
      const payload = await response.json();
      if (active && response.ok) {
        setResults((current) => ({ ...current, [group.id]: payload.results ?? [] }));
        setStudentNames((current) => ({ ...current, ...Object.fromEntries((payload.members as Member[]).map((member) => [member.userId, member.name])) }));
      }
    }));
    return () => { active = false; };
  }, [groups]);

  async function publish(group: Group) {
    setBusy(group.id);
    setMessages((current) => ({ ...current, [group.id]: "" }));
    try {
      const response = await fetch("/api/evaluations/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ groupId: group.id }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "Unable to publish final marks.");
      setResults((current) => ({ ...current, [group.id]: payload.data ?? [] }));
      setMessages((current) => ({ ...current, [group.id]: "Final marks published. The group is now Completed." }));
      window.location.reload();
    } catch (error) {
      setMessages((current) => ({ ...current, [group.id]: error instanceof Error ? error.message : "Unable to publish final marks." }));
    } finally { setBusy(null); }
  }

  return <section className="mt-6 rounded-lg border border-slate-200 p-4">
    <h2 className="text-lg font-semibold">Final mark publication</h2>
    <p className="mt-1 text-sm text-slate-600">Every rubric criterion and required evaluator mark must be complete before publication.</p>
    {groups.length ? <ul className="mt-3 divide-y">{groups.map((group) => <li key={group.id} className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-medium">{group.name}</h3><p className="text-sm text-slate-600">{group.state === "completed" ? "Completed" : "Assigned"}</p></div>{group.state === "assigned" && <button type="button" disabled={busy !== null} onClick={() => void publish(group)} className="rounded bg-green-700 px-3 py-2 text-sm text-white disabled:opacity-50">Publish final marks</button>}</div>
      {group.state === "completed" && results[group.id]?.map((result) => <p key={result.student_user_id} className="mt-2 text-sm">{studentNames[result.student_user_id] ?? "Student"}: total {formatMark(result.total)} / 100 · {result.status}</p>)}
      {messages[group.id] && <p role="status" className="mt-2 text-sm">{messages[group.id]}</p>}
    </li>)}</ul> : <p className="mt-2 text-sm text-slate-600">No allocated groups are ready for evaluation.</p>}
  </section>;
}
