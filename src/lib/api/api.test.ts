import { describe, expect, it } from "vitest";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { assertSameOrigin } from "@/lib/api/csrf";
import { paginationMeta, parsePagination } from "@/lib/api/pagination";
import { parseJson } from "@/lib/api/validation";
import { z } from "zod";

describe("shared API utilities", () => {
  it("uses one JSON error envelope", async () => {
    const response = apiErrorResponse(new ApiError(403, "forbidden", "Denied."));
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: { code: "forbidden", message: "Denied.", details: {} },
    });
  });

  it("hides internal error details", async () => {
    const response = apiErrorResponse(new Error("database secret"));
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: { code: "internal_error", message: "An unexpected error occurred.", details: {} },
    });
  });

  it("validates JSON using the shared Zod path", async () => {
    const schema = z.object({ name: z.string().min(1) });
    await expect(parseJson(new Request("https://app.test", {
      method: "POST", body: JSON.stringify({ name: "Thesis" }),
    }), schema)).resolves.toEqual({ name: "Thesis" });
    await expect(parseJson(new Request("https://app.test", {
      method: "POST", body: JSON.stringify({ name: "" }),
    }), schema)).rejects.toMatchObject({ name: "ZodError" });
  });

  it("parses bounded pagination and returns metadata", () => {
    const page = parsePagination(new URLSearchParams("page=3&pageSize=10"));
    expect(page).toMatchObject({ page: 3, pageSize: 10, from: 20, to: 29 });
    expect(paginationMeta(page, 25)).toEqual({
      page: 3, pageSize: 10, total: 25, pageCount: 3, hasNextPage: false,
    });
    expect(() => parsePagination(new URLSearchParams("pageSize=101"))).toThrow(ApiError);
  });

  it("requires matching Origin on unsafe methods", () => {
    expect(() => assertSameOrigin(new Request("https://app.test/api", {
      method: "POST", headers: { origin: "https://attacker.test" },
    }))).toThrow(ApiError);
    expect(() => assertSameOrigin(new Request("https://app.test/api", {
      method: "POST", headers: { origin: "https://app.test" },
    }))).not.toThrow();
    expect(() => assertSameOrigin(new Request("https://app.test/api", { method: "GET" }))).not.toThrow();
  });
});
