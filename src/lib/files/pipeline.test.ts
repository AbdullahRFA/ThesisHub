import { describe, expect, it } from "vitest";
import { isFileDownloadable, validateFileBytes, validateFileMetadata } from "@/lib/files/validation";
import { ApiError } from "@/lib/api/errors";

describe("shared file pipeline", () => {
  it("allows only JPEG, PNG and WebP profile images up to 10 MB", () => {
    expect(validateFileMetadata("profile_photo", "profile.png", "image/png", 10 * 1024 * 1024)).toBe("profile.png");
    expect(() => validateFileMetadata("profile_photo", "large.png", "image/png", 10 * 1024 * 1024 + 1)).toThrow(ApiError);
    expect(() => validateFileMetadata("profile_photo", "script.svg", "image/svg+xml", 12)).toThrow(ApiError);
    expect(() => validateFileMetadata("profile_photo", "empty.png", "image/png", 0)).toThrow(ApiError);
  });

  it("checks file signatures against the declared content type", () => {
    expect(() => validateFileBytes("profile_photo", "image/png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).not.toThrow();
    expect(() => validateFileBytes("profile_photo", "image/png", new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toThrow(ApiError);
  });

  it("keeps every non-clean scan state blocked from downloads", () => {
    for (const status of ["pending_upload", "pending_scan", "scan_error", "rejected"]) expect(isFileDownloadable(status)).toBe(false);
    expect(isFileDownloadable("clean")).toBe(true);
  });
});
