import { describe, expect, it } from "vitest";
import { roleForPath, roleHome } from "@/lib/auth/redirects";
import { signUpSchema } from "@/lib/auth/schemas";

describe("account roles", () => {
  it("always sends a multi-role account to its highest administrative dashboard", () => {
    expect(roleHome(["teacher", "chairman"])).toBe("/chairman");
    expect(roleHome(["student", "super_admin"])).toBe("/admin");
  });

  it("recognizes each protected role path", () => {
    expect(roleForPath("/student/groups")).toBe("student");
    expect(roleForPath("/teacher/tasks")).toBe("teacher");
    expect(roleForPath("/chairman/sessions")).toBe("chairman");
    expect(roleForPath("/admin/users")).toBe("super_admin");
    expect(roleForPath("/auth/login")).toBeNull();
  });

  it("does not accept a role from self-registration input", () => {
    const parsed = signUpSchema.parse({
      fullName: "New Student",
      email: "student@example.test",
      password: "A-long-password-123",
      role: "super_admin",
    });
    expect(parsed).toEqual({ fullName: "New Student", email: "student@example.test", password: "A-long-password-123" });
    expect(parsed).not.toHaveProperty("role");
  });
});
