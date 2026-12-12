"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const rubricDefault = [{ name: "Literature Review", marks: 20 }, { name: "Methodology", marks: 20 }, { name: "Implementation", marks: 30 }, { name: "Presentation", marks: 15 }, { name: "Final Report", marks: 15 }];
export function PortalSetupForm({ departmentId }: { departmentId: string }) {
  const [notice, setNotice] = useState("");
  const router = useRouter();
  async function submit(formData: FormData) {
    const response = await fetch("/api/sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ departmentId, name: formData.get("name"), batch: formData.get("batch"), groupSizeLimit: Number(formData.get("groupSizeLimit")), minimumPreferences: Number(formData.get("minimumPreferences")), defaultCapacity: Number(formData.get("defaultCapacity")), rankingMethod: formData.get("rankingMethod"), markingMode: formData.get("markingMode"), rubric: rubricDefault, evaluatorModes: Object.fromEntries(rubricDefault.map((c) => [c.name, formData.get(`evaluator-${c.name}`)])), groupDeadline: formData.get("groupDeadline") ? new Date(String(formData.get("groupDeadline"))).toISOString() : null, preferenceDeadline: formData.get("preferenceDeadline") ? new Date(String(formData.get("preferenceDeadline"))).toISOString() : null, retentionDate: formData.get("retentionDate") ? new Date(String(formData.get("retentionDate"))).toISOString() : null }) });
    const result = await response.json();
    if (response.ok) router.push(`/chairman/portals/${result.data.id}`);
    else setNotice(result.error?.message ?? "Unable to create portal.");
  }
  return <form action={submit} className="mt-6 grid max-w-3xl grid-cols-1 gap-4 rounded-xl border bg-white p-6 sm:grid-cols-2">
    <label className="text-sm">Portal name<input name="name" required className="mt-1 block w-full rounded border p-2" /></label>
    <label className="text-sm">Batch<input name="batch" required className="mt-1 block w-full rounded border p-2" /></label>
    <label className="text-sm">Maximum group size<input name="groupSizeLimit" type="number" min="1" defaultValue="2" className="mt-1 block w-full rounded border p-2" /></label>
    <label className="text-sm">Minimum preferences<input name="minimumPreferences" type="number" min="0" defaultValue="1" className="mt-1 block w-full rounded border p-2" /></label>
    <label className="text-sm">Default teacher capacity<input name="defaultCapacity" type="number" min="0" defaultValue="2" className="mt-1 block w-full rounded border p-2" /></label>
    <label className="text-sm">Ranking method<select name="rankingMethod" className="mt-1 block w-full rounded border p-2"><option value="highest_member_cgpa">Highest member CGPA</option><option value="group_average_cgpa">Group average CGPA</option></select></label>
    <label className="text-sm">Marking mode<select name="markingMode" className="mt-1 block w-full rounded border p-2"><option value="group">Shared by group</option><option value="individual">Individual</option></select></label>
    {rubricDefault.map((criterion) => <label key={criterion.name} className="text-sm">{criterion.name} evaluator<select name={`evaluator-${criterion.name}`} className="mt-1 block w-full rounded border p-2"><option value="supervisor">Supervisor</option><option value="others">Other teachers</option><option value="both">Both</option></select></label>)}
    <label className="text-sm">Group formation deadline<input name="groupDeadline" type="datetime-local" className="mt-1 block w-full rounded border p-2" /></label>
    <label className="text-sm">Preference deadline<input name="preferenceDeadline" type="datetime-local" className="mt-1 block w-full rounded border p-2" /></label>
    <label className="text-sm">Retention date<input name="retentionDate" type="datetime-local" className="mt-1 block w-full rounded border p-2" /></label>
    <div className="sm:col-span-2"><p className="text-sm font-medium">Default rubric: 100 marks total</p><p className="mt-1 text-sm text-slate-600">Literature Review 20 · Methodology 20 · Implementation 30 · Presentation 15 · Final Report 15</p></div>
    <button className="rounded bg-blue-700 px-4 py-2 font-semibold text-white sm:col-span-2">Create portal</button>{notice && <p role="status" className="sm:col-span-2">{notice}</p>}
  </form>;
}
