"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type UserRow = { user_id: string; full_name: string; email: string; active: boolean; roles: Array<{ role: string; department_id: string | null }> };
type Department = { id: string; name: string; code: string };

export function UserManagement({ superAdmin }: { superAdmin: boolean }) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [response, departmentsResponse] = await Promise.all([
      fetch("/api/users?pageSize=100"),
      superAdmin ? fetch("/api/departments") : Promise.resolve(null),
    ]);
    const body = await response.json();
    if (response.ok) setUsers(body.data);
    else setMessage(body.error?.message ?? "Could not load users.");
    if (departmentsResponse?.ok) setDepartments((await departmentsResponse.json()).data);
  }, [superAdmin]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setMessage("");
    const values = Object.fromEntries(new FormData(form));
    const body: Record<string, unknown> = { email: values.email, fullName: values.fullName, role: values.role };
    if (values.departmentId) body.departmentId = values.departmentId;
    const response = await fetch("/api/users/invite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json();
    setBusy(false);
    if (!response.ok) return setMessage(result.error?.message ?? "Invitation failed.");
    form.reset();
    setMessage(`Invitation sent to ${result.email}.`);
    await load();
  }

  async function createDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const response = await fetch("/api/departments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: values.name, code: String(values.code).toUpperCase(), timezone: values.timezone }) });
    const body = await response.json();
    if (!response.ok) return setMessage(body.error?.message ?? "Could not create the department.");
    setMessage(`${body.name} department created.`);
    form.reset();
    await load();
  }

  async function deactivate(user: UserRow) {
    const response = await fetch(`/api/users/${user.user_id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ active: !user.active }) });
    const result = await response.json();
    if (!response.ok) return setMessage(result.error?.message ?? "Could not update the account.");
    setMessage(`${user.email} ${user.active ? "deactivated" : "reactivated"}.`);
    await load();
  }

  return <div className="mt-6 space-y-8">
    {superAdmin && <form onSubmit={createDepartment} className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2"><h2 className="sm:col-span-2 font-semibold">Create department</h2><input required name="name" placeholder="Department name" className="rounded-lg border px-3 py-2" /><input required name="code" placeholder="Department code" className="rounded-lg border px-3 py-2" /><input name="timezone" defaultValue="Asia/Dhaka" placeholder="IANA time zone" className="rounded-lg border px-3 py-2" /><button className="rounded-lg bg-slate-800 px-4 py-2 font-semibold text-white">Create department</button></form>}
    <form onSubmit={invite} className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
      <h2 className="sm:col-span-2 font-semibold">Invite staff</h2>
      <input required name="fullName" placeholder="Full name" className="rounded-lg border px-3 py-2" />
      <input required name="email" type="email" placeholder="Email" className="rounded-lg border px-3 py-2" />
      <select name="role" className="rounded-lg border px-3 py-2"><option value="teacher">Teacher</option>{superAdmin && <option value="chairman">Chairman</option>}</select>
      {superAdmin && <select name="departmentId" required className="rounded-lg border px-3 py-2"><option value="">Choose department</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name} ({department.code})</option>)}</select>}
      <button disabled={busy} className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white disabled:opacity-60">{busy ? "Sending…" : "Send invitation"}</button>
    </form>
    {message && <p role="status" className="text-sm text-blue-800">{message}</p>}
    <div><h2 className="font-semibold">Accounts</h2><div className="mt-3 divide-y rounded-xl border">
      {users.map((user) => <article key={user.user_id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-medium">{user.full_name || user.email}</p><p className="text-sm text-slate-500">{user.email} · {user.roles.map((item) => item.role).join(", ") || "No role"}</p></div><button onClick={() => void deactivate(user)} className="rounded-lg border px-3 py-2 text-sm">{user.active ? "Deactivate" : "Reactivate"}</button></article>)}
      {!users.length && <p className="p-4 text-sm text-slate-500">No accounts found.</p>}
    </div></div>
  </div>;
}
