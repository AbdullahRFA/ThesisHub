"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";

type RowError = { line: number; message: string };

export function StudentImport() {
  const [csv, setCsv] = useState("");
  const [errors, setErrors] = useState<RowError[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setCsv(await file.text());
    setErrors([]);
    setMessage(`${file.name} loaded.`);
    event.target.value = "";
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setErrors([]); setMessage("");
    try {
      const response = await fetch("/api/students/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ csv }) });
      const result = await response.json();
      if (result.errors) setErrors(result.errors);
      if (!response.ok) {
        if (!result.errors) throw new Error(result.error?.message ?? "Import failed.");
        setMessage("No rows were imported. Fix each reported error and upload again.");
      } else setMessage(`${result.imported} student record${result.imported === 1 ? "" : "s"} imported and CGPA verified.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Import failed."); }
    finally { setBusy(false); }
  }

  return <section className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
    <h1 className="text-2xl font-semibold">Import student records</h1>
    <p className="mt-2 text-sm text-slate-600">Import can happen before students create accounts. The complete file is validated first; any row error prevents every row from being saved. Matching accounts link to the imported record by email when they register.</p>
    <p className="mt-3 rounded-md bg-slate-50 p-3 font-mono text-xs">student_id,registration_number,email,batch,cgpa</p>
    <label className="mt-5 block text-sm font-medium">Choose CSV file<input type="file" accept=".csv,text/csv" onChange={readFile} className="mt-2 block w-full text-sm" /></label>
    <form onSubmit={submit} className="mt-4 space-y-3">
      <label className="block text-sm font-medium">CSV content<textarea value={csv} onChange={(event) => setCsv(event.target.value)} required rows={12} className="mt-1 block w-full rounded-md border border-slate-300 p-3 font-mono text-xs" /></label>
      <button disabled={busy || !csv.trim()} className="rounded-md bg-blue-700 px-4 py-2 font-medium text-white disabled:opacity-50">{busy ? "Validating…" : "Validate and import"}</button>
    </form>
    {message && <p role="status" className="mt-4 text-sm">{message}</p>}
    {errors.length > 0 && <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-4"><h2 className="font-semibold">CSV errors</h2><ul className="mt-2 list-inside list-disc text-sm">{errors.map((error, index) => <li key={`${error.line}-${index}`}>Row {error.line}: {error.message}</li>)}</ul></div>}
  </section>;
}
