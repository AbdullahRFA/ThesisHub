"use client";

import { useCallback, useEffect, useState } from "react";
import { PreferencesWorkspace } from "@/components/groups/preferences-workspace";

type Profile = { full_name: string; email: string };
type Group = { id: string; name: string; state: string; created_by: string; confirmed_at: string | null };
type Membership = { group_id: string; student_user_id: string; profiles: Profile };
type Invitation = { id: string; group_id: string; invitee_user_id: string; invited_by: string; status: string; expires_at: string | null };
type EligibleStudent = { userId: string; profile: Profile };
type Data = { session: { group_size_limit: number; preference_deadline: string | null }; groups: Group[]; members: Membership[]; invitations: Invitation[]; eligibleStudents: EligibleStudent[] };

export function GroupWorkspace({ sessionId, currentUserId }: { sessionId: string; currentUserId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [name, setName] = useState("Thesis group");
  const [invitee, setInvitee] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch(`/api/groups?sessionId=${sessionId}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message ?? "Unable to load group information.");
    setData(result.data as Data);
  }, [sessionId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load().catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Unable to load group information.")); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function send(url: string, method: string, body?: unknown) {
    setBusy(true);
    try {
      const response = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "The request could not be completed.");
      setNotice("Updated successfully.");
      await load();
    } catch (error) { setNotice(error instanceof Error ? error.message : "The request could not be completed."); }
    finally { setBusy(false); }
  }

  const group = data?.groups[0];
  const ownInvitations = data?.invitations.filter((item) => item.group_id === group?.id) ?? [];
  const receivedInvitations = data?.invitations.filter((item) => item.invitee_user_id === currentUserId && item.status === "pending") ?? [];
  const members = data?.members.filter((member) => member.group_id === group?.id) ?? [];
  const canLeave = !!group && (group.state === "draft" || group.state === "pending");

  return <section className="mt-6 rounded-xl border bg-white p-6">
    <h2 className="text-xl font-semibold">Your thesis group</h2>
    {notice && <p role="status" className="mt-3 text-sm text-slate-700">{notice}</p>}
    {data && !group && <div className="mt-4">
      <p className="text-sm text-slate-600">You can create a group of one or start a group and invite portal members.</p>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void send("/api/groups", "POST", { sessionId, name }); }}>
        <label className="sr-only" htmlFor="group-name">Group name</label><input id="group-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} className="min-h-10 rounded border px-3" />
        <button disabled={busy} className="min-h-10 rounded bg-blue-700 px-4 font-semibold text-white disabled:opacity-50">Create group</button>
      </form>
    </div>}
    {group && <>
      <p className="mt-2 text-slate-600">{group.name} · {group.state.replace("_", " ")} · {members.length}/{data?.session.group_size_limit} members</p>
      <ul className="mt-3 divide-y rounded-lg border">{members.map((member) => <li key={member.student_user_id} className="px-3 py-2">{member.profiles.full_name || member.profiles.email}{member.student_user_id === currentUserId ? " (you)" : ""}</li>)}</ul>
      {group.state === "draft" && <>
        {data?.session.group_size_limit !== 1 && <form className="mt-4 flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); if (invitee) void send(`/api/groups/${group.id}/invitations`, "POST", { inviteeUserId: invitee }); }}>
          <label className="sr-only" htmlFor="invitee">Portal student to invite</label><select id="invitee" className="min-h-10 rounded border px-3" value={invitee} onChange={(event) => setInvitee(event.target.value)}><option value="">Choose a portal student</option>{data?.eligibleStudents.map((student) => <option key={student.userId} value={student.userId}>{student.profile.full_name || student.profile.email} · {student.profile.email}</option>)}</select>
          <button disabled={busy || !invitee || members.length >= (data?.session.group_size_limit ?? 1)} className="min-h-10 rounded border px-4 font-semibold disabled:opacity-50">Send invitation</button>
        </form>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button disabled={busy} onClick={() => void send(`/api/groups/${group.id}/confirm`, "POST")} className="min-h-10 rounded bg-blue-700 px-4 font-semibold text-white disabled:opacity-50">Confirm membership</button>
          {group.created_by === currentUserId && <button disabled={busy} onClick={() => void send(`/api/groups/${group.id}`, "DELETE")} className="min-h-10 rounded border px-4 font-semibold">Delete draft group</button>}
        </div>
      </>}
      {canLeave && <button disabled={busy} onClick={() => void send(`/api/groups/${group.id}/members/me`, "DELETE")} className="mt-3 min-h-10 rounded border px-4 text-sm">Leave group</button>}
      {(group.state === "pending" || group.state === "active") && <PreferencesWorkspace groupId={group.id} onSubmitted={() => { void load().catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Unable to refresh group status.")); }} />}
      {ownInvitations.some((item) => item.status === "pending") && <div className="mt-4"><h3 className="font-semibold">Pending invitations from this group</h3><ul className="mt-2 space-y-2">{ownInvitations.filter((item) => item.status === "pending").map((item) => <li key={item.id} className="flex items-center justify-between gap-3 rounded border px-3 py-2 text-sm"><span>{data?.eligibleStudents.find((student) => student.userId === item.invitee_user_id)?.profile.full_name ?? item.invitee_user_id}</span>{group.created_by === currentUserId && <button disabled={busy} onClick={() => void send(`/api/invitations/${item.id}`, "PATCH", { action: "cancel" })} className="font-semibold text-red-700">Cancel</button>}</li>)}</ul></div>}
    </>}
    {receivedInvitations.length > 0 && <div className="mt-6"><h3 className="font-semibold">Invitations to join a group</h3><ul className="mt-2 space-y-2">{receivedInvitations.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded border p-3"><span>Invitation to join a thesis group</span><div className="flex gap-2"><button disabled={busy} onClick={() => void send(`/api/invitations/${item.id}`, "PATCH", { action: "accept" })} className="rounded bg-blue-700 px-3 py-2 text-sm font-semibold text-white">Accept</button><button disabled={busy} onClick={() => void send(`/api/invitations/${item.id}`, "PATCH", { action: "reject" })} className="rounded border px-3 py-2 text-sm">Reject</button></div></li>)}</ul></div>}
  </section>;
}
