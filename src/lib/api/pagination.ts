import { z } from "zod";
import { ApiError } from "@/lib/api/errors";

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type Pagination = z.infer<typeof paginationSchema> & {
  from: number;
  to: number;
};

export function parsePagination(searchParams: URLSearchParams): Pagination {
  const parsed = paginationSchema.safeParse({
    page: searchParams.get("page") ?? undefined,
    pageSize: searchParams.get("pageSize") ?? undefined,
  });

  if (!parsed.success) {
    throw new ApiError(400, "bad_request", "Pagination parameters are invalid.", {
      issues: parsed.error.issues.map(({ path, message }) => ({ path, message })),
    });
  }

  const from = (parsed.data.page - 1) * parsed.data.pageSize;
  return { ...parsed.data, from, to: from + parsed.data.pageSize - 1 };
}

export function paginationMeta(pagination: Pagination, total: number) {
  const pageCount = Math.ceil(total / pagination.pageSize);
  return {
    page: pagination.page,
    pageSize: pagination.pageSize,
    total,
    pageCount,
    hasNextPage: pagination.page < pageCount,
  };
}

export function paginatedResponse<T>(data: T[], pagination: Pagination, total: number) {
  return { data, pagination: paginationMeta(pagination, total) };
}
