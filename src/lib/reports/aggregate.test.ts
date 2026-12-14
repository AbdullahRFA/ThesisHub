import { describe, expect, it, vi, beforeEach } from "vitest";
import { buildDashboardReport, buildSimplePdf, reportRows, safeCsvCell, toCsv, type PortalReport } from "./aggregate";
import { ApiError } from "@/lib/api/errors";

const portal: PortalReport = {
  id: "portal-1", name: "Thesis", batch: "2026", groups: [
    { id: "g1", name: "Group A", state: "assigned", sessionId: "portal-1", sessionName: "Thesis", batch: "2026", teacherId: "t1", teacherName: "Teacher", progress: 50, deadlines: [], marks: [{ studentName: "Student", total: 82.5, status: "published" }] },
    { id: "g2", name: "Group B", state: "pending", sessionId: "portal-1", sessionName: "Thesis", batch: "2026", teacherId: null, teacherName: "Unallocated", progress: 0, deadlines: [], marks: [] },
  ], teachers: [{ id: "t1", name: "Teacher", sessionId: "portal-1", sessionName: "Thesis", capacity: 2, load: 1 }],
};

describe("report aggregation and exports", () => {
  it("uses consistent dashboard totals and report rows", () => {
    const report = buildDashboardReport([portal]);
    expect([report.totalGroups, report.allocatedGroups, report.unallocatedGroups]).toEqual([2, 1, 1]);
    const allocations = reportRows(report, "allocation");
    expect(allocations.rows).toHaveLength(report.totalGroups);
    expect(reportRows(report, "workload").rows).toHaveLength(portal.teachers.length);
    expect(reportRows(report, "marks").rows).toHaveLength(1);
  });

  it("quotes cells and neutralizes formula-leading values", () => {
    expect(safeCsvCell("=1+1")).toBe("\"'=1+1\"");
    expect(safeCsvCell("  @SUM(A1:A2)")).toBe("\"'  @SUM(A1:A2)\"");
    expect(safeCsvCell("-10")).toBe("\"'-10\"");
    expect(toCsv(["name"], [["A, \"B\""]])).toContain('"A, ""B"""');
  });

  it("exports every row across multiple PDF pages", () => {
    const rows = Array.from({ length: 60 }, (_, index) => [`Group ${index + 1}`]);
    rows[0].push("A".repeat(150));
    const bytes = buildSimplePdf("Allocation", ["Group"], rows);
    const pdf = new TextDecoder().decode(bytes);
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf).toContain("/Count 2");
    expect(pdf).toContain("Group 60");
    expect(pdf).toContain(`(${"A".repeat(100)}) Tj`);
    expect(pdf).toContain(`(${"A".repeat(50)}) Tj`);
  });
});

vi.mock("@/lib/api/auth", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/reports/data", () => ({ loadDepartmentReport: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ getSupabaseAdminClient: vi.fn() }));

describe("report route authorization", () => {
  beforeEach(() => vi.clearAllMocks());
  it("returns forbidden without querying or exporting when role check fails", async () => {
    const { requireRole } = await import("@/lib/api/auth");
    vi.mocked(requireRole).mockRejectedValueOnce(new ApiError(403, "forbidden", "Chairman required."));
    const { GET } = await import("@/app/api/reports/[type]/route");
    const response = await GET(new Request("https://example.test/api/reports/allocation"), { params: Promise.resolve({ type: "allocation" }) });
    expect(response.status).toBe(403);
    const { loadDepartmentReport } = await import("@/lib/reports/data");
    expect(loadDepartmentReport).not.toHaveBeenCalled();
  });

  it("does not export a portal outside the Chairman department", async () => {
    const { requireRole } = await import("@/lib/api/auth");
    vi.mocked(requireRole).mockResolvedValueOnce({ roles: [{ role: "chairman", departmentId: "dept-1" }], user: { id: "chair-1" } } as never);
    const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
    const eq = vi.fn().mockReturnThis();
    const select = vi.fn().mockReturnValue({ eq, maybeSingle });
    const from = vi.fn().mockReturnValue({ select });
    const { getSupabaseAdminClient } = await import("@/lib/supabase/admin");
    vi.mocked(getSupabaseAdminClient).mockReturnValue({ from } as never);
    const { GET } = await import("@/app/api/reports/[type]/route");
    const response = await GET(new Request("https://example.test/api/reports/marks?sessionId=foreign-portal"), { params: Promise.resolve({ type: "marks" }) });
    expect(response.status).toBe(404);
    const { loadDepartmentReport } = await import("@/lib/reports/data");
    expect(loadDepartmentReport).not.toHaveBeenCalled();
  });
});
