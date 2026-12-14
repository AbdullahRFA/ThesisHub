import Link from "next/link";

export function ReportLinks({ sessionId }: { sessionId?: string }) {
  const query = (format: string) => `${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}&` : "?"}format=${format}`;
  return <nav aria-label="Download department reports" className="mt-5 rounded-xl border p-4"><h2 className="font-semibold">Reports</h2><p className="mt-1 text-sm text-slate-600">Download allocation, teacher workload or published marks for {sessionId ? "this portal" : "your department"}.</p><div className="mt-3 flex flex-wrap gap-2">{(["allocation", "workload", "marks"] as const).map((type) => <span key={type} className="flex flex-wrap gap-2 rounded-lg bg-slate-50 p-2 text-sm capitalize"><span className="self-center font-medium">{type}</span><Link className="font-semibold text-blue-700" href={`/api/reports/${type}${query("csv")}`}>CSV</Link><Link className="font-semibold text-blue-700" href={`/api/reports/${type}${query("pdf")}`}>PDF</Link></span>)}</div></nav>;
}
