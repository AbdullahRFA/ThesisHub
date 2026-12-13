import { describe, expect, it } from "vitest";
import { isFileDownloadable, validateFileBytes, validateFileMetadata } from "@/lib/files/validation";
import { ApiError } from "@/lib/api/errors";
import { createSubmissionSchema, reviewSubmissionSchema } from "@/lib/tasks/submission-schemas";

describe("shared file pipeline", () => {
  it("allows only JPEG, PNG and WebP profile images up to 10 MB", () => {
    expect(validateFileMetadata("profile_photo", "profile.png", "image/png", 10 * 1024 * 1024)).toBe("profile.png");
    expect(() => validateFileMetadata("profile_photo", "large.png", "image/png", 10 * 1024 * 1024 + 1)).toThrow(ApiError);
    expect(() => validateFileMetadata("profile_photo", "script.svg", "image/svg+xml", 12)).toThrow(ApiError);
    expect(() => validateFileMetadata("profile_photo", "empty.png", "image/png", 0)).toThrow(ApiError);
  });

  it("allows submission PDF, DOCX, PPTX and ZIP files up to 10 MB only", () => {
    const types = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/zip"];
    for (const contentType of types) expect(validateFileMetadata("submission", "work.file", contentType, 10 * 1024 * 1024)).toBe("work.file");
    expect(() => validateFileMetadata("submission", "too-large.zip", "application/zip", 10 * 1024 * 1024 + 1)).toThrow(ApiError);
    expect(() => validateFileMetadata("submission", "video.mp4", "video/mp4", 1024)).toThrow(ApiError);
  });

  it("checks file signatures against the declared content type", () => {
    expect(() => validateFileBytes("profile_photo", "image/png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).not.toThrow();
    expect(() => validateFileBytes("profile_photo", "image/png", new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toThrow(ApiError);
  });

  it("keeps every non-clean scan state blocked from downloads", () => {
    for (const status of ["pending_upload", "pending_scan", "scan_error", "rejected"]) expect(isFileDownloadable(status)).toBe(false);
    expect(isFileDownloadable("clean")).toBe(true);
  });

  it("validates demo video links and requires review feedback", () => {
    const ids={taskId:"11111111-1111-4111-8111-111111111111",fileId:"22222222-2222-4222-8222-222222222222"};
    expect(createSubmissionSchema.safeParse({...ids,demoVideoUrl:"https://example.com/demo"}).success).toBe(true);
    expect(createSubmissionSchema.safeParse({...ids,demoVideoUrl:"javascript:alert(1)"}).success).toBe(false);
    expect(reviewSubmissionSchema.safeParse({decision:"revision_requested",feedback:"Please revise chapter 2."}).success).toBe(true);
    expect(reviewSubmissionSchema.safeParse({decision:"approved",feedback:" "}).success).toBe(false);
  });
});
