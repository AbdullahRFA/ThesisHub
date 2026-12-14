"use client";

import { useCallback, useEffect, useState } from "react";

type AuditRow = { id: string; actor_id: string | null; action: string; record_type: string; record_id: string | null; old_value: unknown; new_value: unknown; reason: string | null; created_at: string; departments: { timezone: string } | null; profiles: { full_name: string; email: string } | null };
type Result = { data: AuditRow[]; pagination: { page: number; pageCount: number; total: number; hasNextPage: boolean } };

export function AuditLogViewer({ superAdmin }: { superAdmin: boolean }) {
  const [filters, setFilters] = useState({ action: "", recordType: "", from: "", to: "", departmentId: "" });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const update = (key: keyof typeof filters, value: string) => { setFilters((current) => ({ ...current, [key]: value })); setPage(1); };
  const load = useCallback(async () => {
    setLoading(true); setError("");
    const query = new URLSearchParams({ page: String(page), pageSize: "25" });
    for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
    try {
      const response = await fetch(`/api/audit-logs?${query}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not load audit entries.");
      setResult(body);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load audit entries."); }
    finally { setLoading(false); }
  }, [filters, page]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  return <section className="mt-5 space-y-4">
    <form className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(event) => { event.preventDefault(); void load(); }}>
      <label className="text-sm">Action<input className="mt-1 w-full rounded-md border p-2" value={filters.action} onChange={(event) => update("action", event.target.value)} /></label>
      <label className="text-sm">Record type<input className="mt-1 w-full rounded-md border p-2" value={filters.recordType} onChange={(event) => update("recordType", event.target.value)} /></label>
      <label className="text-sm">From<input type="datetime-local" className="mt-1 w-full rounded-md border p-2" value={filters.from} onChange={(event) => update("from", event.target.value ? new Date(event.target.value).toISOString() : "")} /></label>
      <label className="text-sm">To<input type="datetime-local" className="mt-1 w-full rounded-md border p-2" value={filters.to ? new Date(filters.to).toISOString().slice(0, 16) : ""} onChange={(event) => update("to", event.target.value ? new Date(event.target.value).toISOString() : "")} /></label>
      {superAdmin && <label className="text-sm">Department ID<input className="mt-1 w-full rounded-md border p-2" value={filters.departmentId} onChange={(event) => update("departmentId", event.target.value)} /></label>}
      <button className="self-end rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white" type="submit">Apply filters</button>
    </form>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {loading ? <p aria-live="polite">Loading audit entries…</p> : <>
      <p className="text-sm text-slate-600">{result?.pagination.total ?? 0} entries</p>
      <div className="overflow-x-auto rounded-xl border"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50"><tr>{["Time", "Actor", "Action", "Record", "Reason", "Changes"].map((heading) => <th key={heading} className="p-3">{heading}</th>)}</tr></thead><tbody>
        {result?.data.map((row) => <tr key={row.id} className="border-t align-top"><td className="whitespace-nowrap p-3">{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: row.departments?.timezone ?? "UTC" }).format(new Date(row.created_at))}</td><td className="p-3">{row.profiles?.full_name ?? "System"}<br /><span className="text-slate-500">{row.profiles?.email ?? ""}</span></td><td className="p-3">{row.action}</td><td className="p-3">{row.record_type}<br /><span className="text-slate-500">{row.record_id}</span></td><td className="max-w-48 p-3">{row.reason ?? "—"}</td><td className="max-w-64 p-3"><details><summary className="cursor-pointer">View values</summary><pre className="mt-2 whitespace-pre-wrap break-words text-xs">{JSON.stringify({ old: row.old_value, new: row.new_value }, null, 2)}</pre></details></td></tr>)}
        {!result?.data.length && <tr><td colSpan={6} className="p-6 text-center text-slate-500">No audit entries match these filters.</td></tr>}
      </tbody></table></div>
      <nav aria-label="Audit pages" className="flex items-center justify-between"><button className="rounded-md border px-3 py-2 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><span className="text-sm">Page {page} of {result?.pagination.pageCount ?? 0}</span><button className="rounded-md border px-3 py-2 disabled:opacity-40" disabled={!result?.pagination.hasNextPage} onClick={() => setPage((value) => value + 1)}>Next</button></nav>
    </>}
  </section>;
}
