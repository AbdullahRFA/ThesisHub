"use client";
import { useState } from "react";

export function RetentionExport({ sessionId }: { sessionId: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function exportData() {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/sessions/${sessionId}/export`, { method: "POST" });
      if (!response.ok) { const body = await response.json(); throw new Error(body.error?.message ?? "Export failed."); }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a"); link.href = url; link.download = `thesishub-${sessionId}-retention-export.json`; link.click(); URL.revokeObjectURL(url);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Export failed."); }
    finally { setBusy(false); }
  }
  return <div className="mt-5 rounded-xl border p-4"><h2 className="font-semibold">Export before deletion</h2><p className="mt-1 text-sm text-slate-600">Download allocation, workload and published marks as CSV files inside one JSON export.</p><button disabled={busy} onClick={exportData} className="mt-3 rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white">{busy ? "Preparing export…" : "Download retention export"}</button>{error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}</div>;
}
