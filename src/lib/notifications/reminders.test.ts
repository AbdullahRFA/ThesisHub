import { describe, expect, it } from "vitest";
import { reminderDedupeKey } from "@/lib/notifications/reminders";

describe("reminder idempotency", () => {
  it("returns the same key when a reminder job is rerun", () => {
    const firstRun = reminderDedupeKey("task", "task-1", "student-1", 3);
    const secondRun = reminderDedupeKey("task", "task-1", "student-1", 3);
    expect(firstRun).toBe(secondRun);
  });

  it("keeps different recipients and reminder days separate", () => {
    expect(reminderDedupeKey("task", "task-1", "student-1", 3)).not.toBe(reminderDedupeKey("task", "task-1", "student-2", 3));
    expect(reminderDedupeKey("task", "task-1", "student-1", 3)).not.toBe(reminderDedupeKey("task", "task-1", "student-1", 1));
  });
});
