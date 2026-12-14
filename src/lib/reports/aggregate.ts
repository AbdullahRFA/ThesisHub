import { calculateApprovedProgress } from "@/lib/tasks/progress";

export type ReportGroup = {
  id: string; name: string; state: string; sessionId: string; sessionName: string;
  batch: string; teacherId: string | null; teacherName: string; allocationReason?: string;
  progress: number; deadlines: Array<{ label: string; date: string | null }>;
  marks: Array<{ studentName: string; total: number; status: string }>;
};
export type ReportTeacher = { id: string; name: string; sessionId: string; sessionName: string; capacity: number; load: number };
export type PortalReport = { id: string; name: string; batch: string; groups: ReportGroup[]; teachers: ReportTeacher[] };
export type DashboardReport = { portals: PortalReport[]; totalGroups: number; allocatedGroups: number; unallocatedGroups: number; averageProgress: number };

export function buildDashboardReport(portals: PortalReport[]): DashboardReport {
  const groups = portals.flatMap((portal) => portal.groups);
  const allocatedGroups = groups.filter((group) => group.teacherId !== null).length;
  return {
    portals,
    totalGroups: groups.length,
    allocatedGroups,
    unallocatedGroups: groups.length - allocatedGroups,
    averageProgress: groups.length ? Math.round(groups.reduce((sum, group) => sum + group.progress, 0) / groups.length * 100) / 100 : 0,
  };
}

export function calculateWorkload(portals: PortalReport[]): ReportTeacher[] {
  return portals.flatMap((portal) => portal.teachers);
}

export function safeCsvCell(value: unknown): string {
  let text = String(value ?? "");
  if (/^[\u0000-\u0020]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((row) => row.map(safeCsvCell).join(",")).join("\r\n");
}

export function reportRows(report: DashboardReport, type: "allocation" | "workload" | "marks"): { headers: string[]; rows: unknown[][] } {
  if (type === "workload") return {
    headers: ["Portal", "Batch", "Teacher", "Allocated groups", "Capacity", "Capacity used (%)"],
    rows: calculateWorkload(report.portals).map((teacher) => [teacher.sessionName, report.portals.find((portal) => portal.id === teacher.sessionId)?.batch, teacher.name, teacher.load, teacher.capacity, teacher.capacity ? Math.round(teacher.load / teacher.capacity * 10000) / 100 : 0]),
  };
  if (type === "marks") return {
    headers: ["Portal", "Batch", "Group", "Student", "Published total", "Status"],
    rows: report.portals.flatMap((portal) => portal.groups.flatMap((group) => group.marks.map((mark) => [portal.name, portal.batch, group.name, mark.studentName, mark.total, mark.status]))),
  };
  return {
    headers: ["Portal", "Batch", "Group", "Group status", "Supervisor", "Approved progress (%)"],
    rows: report.portals.flatMap((portal) => portal.groups.map((group) => [portal.name, portal.batch, group.name, group.state, group.teacherName, group.progress])),
  };
}

export function buildSimplePdf(title: string, headers: string[], rows: unknown[][]): Uint8Array {
  const wrap = (value: string) => {
    const result: string[] = [];
    let remaining = value;
    while (remaining.length > 100) {
      const splitAt = remaining.lastIndexOf(" ", 100);
      const boundary = splitAt > 0 ? splitAt : 100;
      result.push(remaining.slice(0, boundary));
      remaining = remaining.slice(boundary).trimStart();
    }
    result.push(remaining);
    return result;
  };
  const lines = [
    ...wrap(title),
    ...wrap(headers.join(" | ")),
    ...rows.flatMap((row) => wrap(row.map((item) => String(item ?? "")).join(" | "))),
  ];
  const escape = (value: string) => value.replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)").replace(/[^\x20-\x7E]/g, "?");
  const pages = Array.from({ length: Math.max(1, Math.ceil(lines.length / 54)) }, (_, index) => lines.slice(index * 54, (index + 1) * 54));
  const objects = ["", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  const pageIds: number[] = [];
  pages.forEach((pageLines) => {
    const pageId = objects.length + 1;
    const contentId = pageId + 1;
    pageIds.push(pageId);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`);
    const content = ["BT", "/F1 9 Tf", "40 800 Td", ...pageLines.flatMap((line, index) => [index ? "0 -14 Td" : "", `(${escape(line.slice(0, 120))}) Tj`]), "ET"].filter(Boolean).join("\n");
    objects.push(`<< /Length ${new TextEncoder().encode(content).length} >>\nstream\n${content}\nendstream`);
  });
  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(new TextEncoder().encode(pdf).length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

export function approvedProgress(tasks: Array<{ weight: number | string; status: string }>): number {
  return calculateApprovedProgress(tasks);
}
