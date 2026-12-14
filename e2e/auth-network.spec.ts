import { expect, test } from "@playwright/test";

test("login form reports network failures and becomes usable again", async ({ page }) => {
  await page.route("**/api/auth/login", (route) => route.abort());
  await page.goto("/auth/login");
  await page.getByLabel("Email").fill("student@example.edu");
  await page.getByLabel("Password").fill("not-a-real-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("We could not reach ThesisHub. Check your connection and try again.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();
});
