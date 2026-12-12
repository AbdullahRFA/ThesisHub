import { expect, test } from "@playwright/test";

test("public account pages offer Student registration without a role selector", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Thesis supervision, in one workspace." })).toBeVisible();
  await page.getByRole("link", { name: "Student registration" }).click();
  await expect(page.getByRole("heading", { name: "Create your student account" })).toBeVisible();
  await expect(page.getByText("Your role is set to Student automatically.")).toBeVisible();
  await expect(page.locator("select[name=role], input[name=role]")).toHaveCount(0);
});

test("each role dashboard requires an authenticated session", async ({ page }) => {
  for (const path of ["/student", "/teacher", "/chairman", "/admin"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/auth\/login$/);
  }
});
