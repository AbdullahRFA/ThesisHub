"use client";
import { useState, type FormEvent } from "react";

function utcToDepartmentInput(value: string, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}
function departmentInputToUtc(value: string, timezone: string) {
  const [date, time] = value.split("T");
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let result = desired;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(result));
    const part = (type: string) => Number(parts.find((item) => item.type === type)?.value ?? 0);
    result += desired - Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"));
  }
  return new Date(result).toISOString();
}

export function PortalControls({ sessionId, status, retentionDate, timezone }: { sessionId: string; status: string; retentionDate: string | null; timezone: string }) {
  const [notice, setNotice] = useState("");
  const [invite, setInvite] = useState<{ code: string; link: string; id: string; expires_at: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function openPortal() { setBusy(true); const response = await fetch(`/api/sessions/${sessionId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "open" }) }); const result = await response.json(); setBusy(false); if (!response.ok) return setNotice(result.error?.message ?? "Unable to open portal."); window.location.reload(); }
  async function createInvite() { setBusy(true); const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(); const response = await fetch(`/api/sessions/${sessionId}/join-codes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expiresAt }) }); const result = await response.json(); setBusy(false); if (!response.ok) return setNotice(result.error?.message ?? "Unable to create invite."); setInvite(result.data); setNotice("Share this invite before it expires. The code is shown once."); }
  async function revokeInvite() { if (!invite) return; setBusy(true); const response = await fetch(`/api/join-codes/${invite.id}`, { method: "DELETE" }); const result = await response.json(); setBusy(false); if (!response.ok) return setNotice(result.error?.message ?? "Unable to revoke invite."); setInvite(null); setNotice("Invite revoked."); }
  async function saveRetention(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = new FormData(event.currentTarget); const value = String(form.get("retentionDate") ?? ""); setBusy(true); const response = await fetch(`/api/sessions/${sessionId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ retentionDate: value ? departmentInputToUtc(value, timezone) : null }) }); const result = await response.json(); setBusy(false); if (!response.ok) return setNotice(result.error?.message ?? "Unable to update retention date."); setNotice("Retention date saved."); }
  return <section className="mt-5 rounded-xl border bg-white p-6"><h2 className="text-xl font-semibold">Portal access and retention</h2><div className="mt-4 flex flex-wrap gap-3">{status === "setup" && <button disabled={busy} onClick={openPortal} className="rounded bg-blue-700 px-4 py-2 font-semibold text-white">Open portal</button>}{status === "open" && <button disabled={busy} onClick={createInvite} className="rounded bg-blue-700 px-4 py-2 font-semibold text-white">Create 7-day invite</button>}<a className="rounded border px-4 py-2" href={`/chairman/portals/${sessionId}/members`}>Review join requests</a></div><form onSubmit={saveRetention} className="mt-5 flex flex-wrap items-end gap-3 border-t pt-4"><label className="text-sm">Retention date ({timezone})<input name="retentionDate" type="datetime-local" defaultValue={retentionDate ? utcToDepartmentInput(retentionDate, timezone) : ""} className="mt-1 block rounded border p-2" /></label><button disabled={busy} className="rounded border px-4 py-2 text-sm font-semibold">Save retention date</button><p className="basis-full text-xs text-slate-500">A reminder is sent 14 days before this date. Thesis data is never deleted automatically.</p></form>{notice && <p role="status" className="mt-3 text-sm">{notice}</p>}{invite && <div className="mt-4 rounded bg-slate-50 p-4"><p className="font-semibold">Join code: <code>{invite.code}</code></p><p className="mt-1 break-all text-sm"><a className="text-blue-700 underline" href={invite.link}>{invite.link}</a></p><p className="mt-1 text-xs text-slate-500">Expires {new Date(invite.expires_at).toLocaleString()}</p><button disabled={busy} onClick={revokeInvite} className="mt-3 rounded border px-3 py-1.5 text-sm">Revoke invite</button></div>}</section>;
}
