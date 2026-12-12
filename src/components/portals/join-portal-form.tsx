"use client";
import { useState, type FormEvent } from "react";
export function JoinPortalForm({ initialCode = "" }: { initialCode?: string }) {
  const [code, setCode] = useState(initialCode); const [notice, setNotice] = useState("");
  async function submit(event: FormEvent) { event.preventDefault(); const response = await fetch("/api/sessions/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) }); const result = await response.json(); setNotice(response.ok ? (result.data.status === "active" ? `You joined ${result.data.name ?? "the portal"}.` : "Your request is waiting for Chairman approval.") : result.error?.message ?? "Unable to join portal."); }
  return <form onSubmit={submit} className="mt-5 max-w-lg space-y-4 rounded-xl border bg-white p-6"><label className="block text-sm font-medium">Join code<input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" required className="mt-1 block w-full rounded border p-2" /></label><button className="rounded bg-blue-700 px-4 py-2 font-semibold text-white">Join portal</button>{notice && <p role="status">{notice}</p>}</form>;
}
