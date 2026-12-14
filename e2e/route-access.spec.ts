import { expect, test } from "@playwright/test";

test("all role pages redirect anonymous visitors before rendering", async ({ page }) => {
  const protectedPages = [
    "/student", "/student/join", "/student/profile", "/student/portals/example", "/student/portals/example/group",
    "/teacher", "/teacher/profile",
    "/chairman", "/chairman/users", "/chairman/students", "/chairman/students/import", "/chairman/audit",
    "/chairman/portals/new", "/chairman/portals/example", "/chairman/portals/example/members",
    "/admin", "/admin/users", "/admin/audit",
  ];
  for (const path of protectedPages) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/auth\/login$/);
  }
});
