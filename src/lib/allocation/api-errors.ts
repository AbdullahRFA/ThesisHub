import { ApiError } from "@/lib/api/errors";

export function mapAllocationError(error: { code?: string; message: string }): Error {
  if (error.code === "P0002") return new ApiError(404, "not_found", error.message);
  if (error.code === "23514" || error.code === "40001") return new ApiError(409, "conflict", error.message);
  return new Error(error.message);
}
