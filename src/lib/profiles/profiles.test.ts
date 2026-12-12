import { describe, expect, it } from "vitest";
import { studentProfileSchema } from "@/lib/profiles/schemas";
import { parseCsv } from "@/lib/profiles/csv";

describe("student profiles and CSV imports", () => {
  it("does not accept a CGPA field in student profile edits", () => {
    const parsed = studentProfileSchema.parse({ fullName: "Student", tagIds: [], cgpa: 4 });
    expect(parsed).not.toHaveProperty("cgpa");
  });

  it("parses quoted values and embedded newlines as rows", () => {
    expect(parseCsv('student_id,registration_number,email,batch,cgpa\nS-1,R-1,a@example.test,2026,3.5\nS-2,R-2,b@example.test,"Batch, A",3.2'))
      .toEqual([["student_id", "registration_number", "email", "batch", "cgpa"], ["S-1", "R-1", "a@example.test", "2026", "3.5"], ["S-2", "R-2", "b@example.test", "Batch, A", "3.2"]]);
  });

  it("rejects malformed quoted CSV instead of importing partial rows", () => {
    expect(() => parseCsv('student_id,email\nS-1,"a@example.test')).toThrow("unclosed quoted field");
  });
});
