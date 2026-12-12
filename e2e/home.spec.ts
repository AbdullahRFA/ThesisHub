import { expect, test } from "@playwright/test";

test("home dashboard opens with department overview", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Overview" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Fall 2026 Thesis Projects" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Upcoming milestones" })).toBeVisible();
});
