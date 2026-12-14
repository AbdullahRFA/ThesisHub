"use client";
import { useState } from "react";

type Progress = { status: "in_progress" | "completed"; nextPathIndex: number; totalFiles: number; remainingFiles?: number };
export function RetentionDeletion({ sessionId, sessionName, status }: { sessionId: string; sessionName: string; status: string }) {
  const [confirmation, setConfirmation] = useState("");
  const [progress, setProgress] = useState<Progress | null>(status === "data_deleted" ? { status: "completed", nextPathIndex: 0, totalFiles: 0 } : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function continueDeletion() {
    setBusy(true); setError("");
    try {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const response = await fetch(`/api/sessions/${sessionId}/data`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmation }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error?.message ?? "Deletion could not continue.");
        setProgress(result);
        if (result.status === "completed") { setConfirmation(""); break; }
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Deletion could not continue."); }
    finally { setBusy(false); }
  }
  return <section className="mt-5 rounded-xl border border-red-200 p-4"><h2 className="font-semibold text-red-900">Delete portal records and files</h2><p className="mt-1 text-sm text-slate-700">Deletion is manual, permanent, and recorded in the audit log. Export anything needed first. Accounts and audit entries are kept. This process can be resumed with the same confirmation if interrupted.</p>{progress?.status === "completed" ? <p role="status" className="mt-3 font-medium text-green-800">Portal thesis records and files have been deleted.</p> : <><label className="mt-3 block text-sm">Type <strong>DELETE {sessionName}</strong> to confirm<input className="mt-1 block w-full rounded border p-2" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" /></label><button disabled={busy || confirmation !== `DELETE ${sessionName}`} onClick={continueDeletion} className="mt-3 rounded bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy ? "Deleting…" : progress ? "Resume deletion" : "Confirm and delete"}</button></>}{progress?.status === "in_progress" && <p role="status" className="mt-3 text-sm">Removed {progress.nextPathIndex} of {progress.totalFiles} files. {progress.remainingFiles} remain. Continue or resume to finish.</p>}{error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}</section>;
}
