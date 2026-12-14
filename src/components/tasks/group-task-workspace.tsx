"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { thesisStageLabels, thesisStages } from "@/lib/tasks/schemas";

type Task = { id: string; title: string; description: string; stage: typeof thesisStages[number]; deadline: string | null; weight: number; status: "open" | "approved" | "cancelled"; has_submissions: boolean };
type Submission = { id:string; version:number; is_late:boolean; status:string; feedback:string|null; upload_file_id:string };

export function GroupTaskWorkspace({ groupId, timezone }: { groupId: string; timezone: string }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [progress, setProgress] = useState(0);
  const [weightsComplete, setWeightsComplete] = useState(false);
  const [currentStage, setCurrentStage] = useState<typeof thesisStages[number]>("proposal");
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [stage, setStage] = useState<typeof thesisStages[number]>("proposal");
  const [weight, setWeight] = useState("10");
  const [deadline, setDeadline] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [submissions,setSubmissions]=useState<Record<string,Submission[]>>({});

  const load = useCallback(async () => {
    const response = await fetch(`/api/tasks?groupId=${groupId}`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message ?? "Unable to load tasks.");
    setTasks(result.data);
    setProgress(result.progress);
    setWeightsComplete(result.weightsComplete);
    setCurrentStage(result.currentStage);
    const lists=await Promise.all((result.data as Task[]).map(async task=>{const response=await fetch(`/api/submissions?taskId=${task.id}`);const value=await response.json();return [task.id,response.ok?value.data:[]] as const;}));
    setSubmissions(Object.fromEntries(lists));
  }, [groupId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load().catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Unable to load tasks.")); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  function beginEdit(task: Task) {
    setEditing(task.id); setTitle(task.title); setDescription(task.description); setStage(task.stage);
    setWeight(String(task.weight)); setDeadline(task.deadline ? utcToDepartmentInput(task.deadline, timezone) : "");
  }

  async function uploadAttachment(taskId: string) {
    if (!attachment) return;
    const urlResponse = await fetch("/api/files/upload-url", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ purpose: "task_attachment", name: attachment.name, contentType: attachment.type, sizeBytes: attachment.size, taskId }) });
    const urlResult = await urlResponse.json();
    if (!urlResponse.ok) throw new Error(urlResult.error?.message ?? "Unable to prepare attachment upload.");
    const supabase = getSupabaseBrowserClient();
    const { error } = await supabase.storage.from("thesis-private").uploadToSignedUrl(urlResult.path, urlResult.token, attachment);
    if (error) throw new Error(error.message);
    const completeResponse = await fetch(`/api/files/${urlResult.fileId}/complete`, { method: "POST" });
    const completeResult = await completeResponse.json();
    if (!completeResponse.ok) throw new Error(completeResult.error?.message ?? "Unable to complete attachment upload.");
    const attachResponse = await fetch(`/api/tasks/${taskId}/attachments`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileIds: [urlResult.fileId] }) });
    const attachResult = await attachResponse.json();
    if (!attachResponse.ok) throw new Error(attachResult.error?.message ?? "Unable to attach the uploaded file.");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const body = { ...(editing ? {} : { groupId }), title, description, stage, weight: Number(weight), deadline: deadline ? departmentInputToUtc(deadline, timezone) : null };
      const response = await fetch(editing ? `/api/tasks/${editing}` : "/api/tasks", { method: editing ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to save task.");
      await uploadAttachment(result.data.id);
      setEditing(null); setTitle(""); setDescription(""); setWeight("10"); setDeadline(""); setAttachment(null);
      await load(); setMessage("Task saved.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to save task."); }
    finally { setBusy(false); }
  }

  async function remove(task: Task) {
    const reason = task.has_submissions ? window.prompt("This task has submissions. Enter a reason to cancel it:") : null;
    if (task.has_submissions && !reason?.trim()) return;
    if (!task.has_submissions && !window.confirm(`Delete “${task.title}”?`)) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/tasks/${task.id}`, { method: "DELETE", ...(reason ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) } : {}) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to remove task.");
      await load(); setMessage(task.has_submissions ? "Task cancelled." : "Task deleted.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to remove task."); }
    finally { setBusy(false); }
  }

  async function advance() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/groups/${groupId}/stage`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to advance stage.");
      await load(); setMessage(`Stage advanced to ${result.data.label}.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to advance stage."); }
    finally { setBusy(false); }
  }

  async function reviewSubmission(id:string,decision:"approved"|"revision_requested"){
    const feedback=window.prompt(decision==="approved"?"Feedback for this submission:":"Explain what needs revision:");if(!feedback?.trim())return;
    setBusy(true);try{const response=await fetch(`/api/submissions/${id}/review`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({decision,feedback})});const result=await response.json();if(!response.ok)throw new Error(result.error?.message??"Review failed.");await load();setMessage(decision==="approved"?"Submission approved.":"Revision requested.");}catch(error){setMessage(error instanceof Error?error.message:"Review failed.");}finally{setBusy(false);}
  }

  return <section className="mt-4 rounded-lg border border-slate-200 p-4" aria-label={`Tasks for group ${groupId}`}>
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-semibold">Thesis tasks</h4><p className="text-sm text-slate-600">Stage: {thesisStageLabels[currentStage]} · Approved progress: {progress}% · Weights {weightsComplete ? "total 100%" : "incomplete"}</p></div><button type="button" onClick={advance} disabled={busy || !weightsComplete || currentStage === "defense"} className="rounded border px-3 py-2 text-sm disabled:opacity-50">Advance stage</button></div>
    <ul className="mt-3 divide-y">{tasks.map((task) => <li key={task.id} className="py-2"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{task.title} <span className="text-sm font-normal text-slate-600">· {task.weight}% · {task.status}</span></p><p className="text-sm text-slate-600">{thesisStageLabels[task.stage]}{task.deadline ? ` · Due ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(new Date(task.deadline))} (${timezone})` : ""}</p></div>{task.status !== "cancelled" && <div className="flex gap-2"><button type="button" onClick={() => beginEdit(task)} disabled={busy} className="rounded border px-2 py-1 text-sm">Edit</button><button type="button" onClick={() => void remove(task)} disabled={busy} className="rounded border px-2 py-1 text-sm">Delete / cancel</button></div>}</div>{(submissions[task.id]??[]).map(item=><div key={item.id} className="mt-2 rounded border p-3 text-sm">Version {item.version}{item.is_late?" · Late":""} · {item.status}<button type="button" className="ml-2 text-blue-700 underline" onClick={async()=>{const r=await fetch(`/api/files/${item.upload_file_id}/download`);const j=await r.json();if(r.ok)window.open(j.url,"_blank","noopener,noreferrer");else setMessage(j.error?.message??"Download unavailable.");}}>Download</button><div className="mt-2 flex gap-2"><button disabled={busy} onClick={()=>void reviewSubmission(item.id,"approved")} className="rounded border px-2 py-1">Approve</button><button disabled={busy} onClick={()=>void reviewSubmission(item.id,"revision_requested")} className="rounded border px-2 py-1">Request revision</button></div>{item.feedback&&<p className="mt-1">Feedback: {item.feedback}</p>}</div>)}</li>)}</ul>
    <form onSubmit={submit} className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-2">
      <label className="grid gap-1 text-sm">Title<input required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} className="rounded border px-3 py-2" /></label>
      <label className="grid gap-1 text-sm">Stage<select value={stage} onChange={(event) => setStage(event.target.value as typeof stage)} className="rounded border px-3 py-2">{thesisStages.map((item) => <option key={item} value={item}>{thesisStageLabels[item]}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Weight (%)<input required type="number" min="0.01" max="100" step="0.01" value={weight} onChange={(event) => setWeight(event.target.value)} className="rounded border px-3 py-2" /></label>
      <label className="grid gap-1 text-sm">Deadline ({timezone})<input type="datetime-local" value={deadline} onChange={(event) => setDeadline(event.target.value)} className="rounded border px-3 py-2" /></label>
      <label className="grid gap-1 text-sm sm:col-span-2">Description<textarea maxLength={10000} value={description} onChange={(event) => setDescription(event.target.value)} className="min-h-20 rounded border px-3 py-2" /></label>
      <label className="grid gap-1 text-sm sm:col-span-2">Attachment (PDF, DOCX, PPTX or ZIP; scanned before download)<input type="file" accept="application/pdf,.docx,.pptx,.zip" onChange={(event) => setAttachment(event.target.files?.[0] ?? null)} /></label>
      <div className="flex gap-2"><button disabled={busy} className="rounded bg-blue-700 px-3 py-2 text-sm text-white disabled:opacity-50">{editing ? "Save changes" : "Create task"}</button>{editing && <button type="button" onClick={() => setEditing(null)} className="rounded border px-3 py-2 text-sm">Stop editing</button>}</div>
    </form>
    {message && <p role="status" className="mt-3 text-sm text-slate-700">{message}</p>}
  </section>;
}

function utcToDepartmentInput(value: string, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

function departmentInputToUtc(value: string, timezone: string): string {
  const [date, time] = value.split("T");
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let estimate = target;
  for (let attempt = 0; attempt < 3; attempt++) {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(estimate));
    const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value ?? 0);
    const represented = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"));
    estimate += target - represented;
  }
  return new Date(estimate).toISOString();
}
