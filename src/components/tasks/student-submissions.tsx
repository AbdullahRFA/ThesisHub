"use client";
import { useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

type Submission={id:string;version:number;submitted_at:string;is_late:boolean;status:string;feedback:string|null;demo_video_url:string|null;upload_file_id:string};
export function StudentSubmissions({taskId}:{taskId:string}){
 const [rows,setRows]=useState<Submission[]>([]); const [message,setMessage]=useState(""); const [busy,setBusy]=useState(false);
 async function load(){const r=await fetch(`/api/submissions?taskId=${taskId}`);const j=await r.json();if(r.ok)setRows(j.data);else setMessage(j.error?.message??"Unable to load submissions.");}
 async function submit(event:React.FormEvent<HTMLFormElement>){event.preventDefault();const target=event.currentTarget;const form=new FormData(target);const file=form.get("file");if(!(file instanceof File))return;setBusy(true);setMessage("");try{
  const started=await fetch("/api/files/upload-url",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({purpose:"submission",name:file.name,contentType:file.type,sizeBytes:file.size,taskId})});const upload=await started.json();if(!started.ok)throw new Error(upload.error?.message??"Upload could not start.");
  const {error}=await getSupabaseBrowserClient().storage.from("thesis-private").uploadToSignedUrl(upload.path,upload.token,file,{contentType:file.type,upsert:false});if(error)throw error;
  const complete=await fetch(`/api/files/${upload.fileId}/complete`,{method:"POST"});const completed=await complete.json();if(!complete.ok)throw new Error(completed.error?.message??"Upload could not complete.");
  const response=await fetch("/api/submissions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({taskId,fileId:upload.fileId,demoVideoUrl:String(form.get("demoVideoUrl")??"")})});const result=await response.json();if(!response.ok)throw new Error(result.error?.message??"Submission failed.");
  target.reset();setMessage("Submission received. The file is available after its malware scan passes.");await load();
 }catch(error){setMessage(error instanceof Error?error.message:"Submission failed.");}finally{setBusy(false);}}
 async function download(id:string){const r=await fetch(`/api/files/${id}/download`);const j=await r.json();if(!r.ok){setMessage(j.error?.message??"Download unavailable.");return;}window.open(j.url,"_blank","noopener,noreferrer");}
 return <section className="mt-4 rounded-lg border p-4"><h3 className="font-semibold">Submissions</h3><form className="mt-3 grid gap-2" onSubmit={submit}><label className="text-sm">File (PDF, DOCX, PPTX or ZIP; max 10 MB)<input required name="file" type="file" accept="application/pdf,.docx,.pptx,.zip" className="mt-1 block w-full" /></label><label className="text-sm">Demo video link (optional)<input name="demoVideoUrl" type="url" maxLength={2048} className="mt-1 block w-full rounded border p-2" placeholder="https://…" /></label><button disabled={busy} className="w-fit rounded bg-blue-700 px-3 py-2 text-white">{busy?"Uploading…":"Submit / resubmit"}</button></form><ul className="mt-3 divide-y">{rows.map(row=><li key={row.id} className="py-2 text-sm">Version {row.version} · {row.status}{row.is_late?" · Late":""}{row.feedback&&<p>Feedback: {row.feedback}</p>}<button className="ml-2 text-blue-700 underline" onClick={()=>download(row.upload_file_id)}>Download</button></li>)}</ul>{message&&<p className="mt-2 text-sm" role="status">{message}</p>}</section>;
}
