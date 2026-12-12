"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

type Props = { kind: "student" | "teacher" };
type Tag = { id: string; name: string };

export function ProfileEditor({ kind }: Props) {
  const endpoint = kind === "student" ? "/api/students/me" : "/api/teachers/me";
  const [profile, setProfile] = useState<Record<string, unknown>>({});
  const [record, setRecord] = useState<Record<string, unknown> | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [availableTags, setAvailableTags] = useState<Tag[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [formVersion, setFormVersion] = useState(0);

  const load = useCallback(async () => {
    const response = await fetch(endpoint, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message ?? "Unable to load profile.");
    setProfile(result.profile ?? {});
    setRecord(result.record ?? result.teacher ?? null);
    const saved: Tag[] = (result.tags ?? []).map((item: { tag_id: string; tags: Tag }) => item.tags);
    setSelected(saved.map((tag) => tag.id));
    setAvailableTags(result.availableTags ?? []);
    setFormVersion((version) => version + 1);
  }, [endpoint]);

  useEffect(() => { void Promise.resolve().then(load).catch((error: Error) => setMessage(error.message)); }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const form = new FormData(event.currentTarget);
    const body = kind === "student"
      ? { fullName: form.get("fullName"), tagIds: selected }
      : { designation: form.get("designation"), availability: form.get("availability") === "on", tagIds: selected };
    try {
      const response = await fetch(endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to save profile.");
      setMessage("Profile saved.");
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to save profile."); }
    finally { setBusy(false); }
  }

  async function uploadPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/files/upload-url", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ purpose: "profile_photo", name: file.name, contentType: file.type, sizeBytes: file.size }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to start upload.");
      const { error } = await getSupabaseBrowserClient().storage.from("thesis-private").uploadToSignedUrl(result.path, result.token, file, { contentType: file.type, upsert: false });
      if (error) throw new Error(error.message);
      const complete = await fetch(`/api/files/${result.fileId}/complete`, { method: "POST" });
      const completion = await complete.json();
      if (!complete.ok) throw new Error(completion.error?.message ?? "Unable to finish upload.");
      setMessage("Photo uploaded. It will appear after the malware scan passes.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to upload photo."); }
    finally { setBusy(false); event.target.value = ""; }
  }

  return <section className="mx-auto w-full max-w-3xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
    <h1 className="text-2xl font-semibold text-slate-900">{kind === "student" ? "Student profile" : "Teacher profile"}</h1>
    <p className="mt-1 text-sm text-slate-600">Update your profile details and photo.</p>
    {typeof profile.photo_url === "string" && <Image src={profile.photo_url} alt="Profile photo" width={96} height={96} unoptimized className="mt-5 h-24 w-24 rounded-full object-cover" />}
    <label className="mt-5 block text-sm font-medium">Profile photo <span className="font-normal text-slate-500">JPEG, PNG or WebP, up to 10 MB</span>
      <input className="mt-2 block w-full text-sm" type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} disabled={busy} />
    </label>
    <form key={formVersion} onSubmit={save} className="mt-6 space-y-5">
      {kind === "student" ? <>
        <label className="block text-sm font-medium">Name<input name="fullName" required maxLength={160} defaultValue={String(profile.full_name ?? "")} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <ReadOnly label="Email" value={profile.email} />
        <div className="grid gap-3 sm:grid-cols-2">
          <ReadOnly label="Student ID" value={record?.student_id} />
          <ReadOnly label="Registration number" value={record?.registration_number} />
          <ReadOnly label="Batch" value={record?.batch} />
          <ReadOnly label="Verified CGPA" value={record?.cgpa_verified ? record.cgpa : "Not verified"} />
        </div>
      </> : <>
        <label className="block text-sm font-medium">Name<input value={String(profile.full_name ?? "")} readOnly className="mt-1 block w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2" /></label>
        <ReadOnly label="Email" value={profile.email} />
        <label className="block text-sm font-medium">Designation<input name="designation" maxLength={160} defaultValue={String(record?.designation ?? "")} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="flex items-center gap-2 text-sm"><input name="availability" type="checkbox" defaultChecked={record?.availability !== false} /> Available for supervision</label>
      </>}
      <fieldset><legend className="text-sm font-medium">{kind === "student" ? "Skills and research interests" : "Research areas"}</legend>
        {!availableTags.length ? <p className="mt-1 text-sm text-slate-500">No department tags are available yet.</p> : <div className="mt-2 flex flex-wrap gap-2">{availableTags.map((tag) => <label key={tag.id} className="flex items-center gap-1 rounded-full border px-3 py-1 text-sm"><input type="checkbox" checked={selected.includes(tag.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, tag.id] : current.filter((id) => id !== tag.id))} />{tag.name}</label>)}</div>}
      </fieldset>
      <button disabled={busy} className="rounded-md bg-blue-700 px-4 py-2 font-medium text-white disabled:opacity-50">{busy ? "Saving…" : "Save profile"}</button>
    </form>
    {message && <p role="status" className="mt-4 text-sm text-slate-700">{message}</p>}
  </section>;
}

function ReadOnly({ label, value }: { label: string; value: unknown }) {
  return <div className="rounded-md bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-sm font-medium">{value == null ? "Not imported" : String(value)}</p></div>;
}
