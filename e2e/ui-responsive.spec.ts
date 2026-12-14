import { expect, test } from "@playwright/test";

test("public account screens fit mobile, tablet and desktop viewports", async ({ page }) => {
  const routes = ["/", "/auth/login", "/auth/register", "/auth/forgot-password", "/auth/reset-password", "/auth/check-email"];
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of routes) {
      await page.goto(path);
      await expect(page.locator("body")).toBeVisible();
      const widths = await page.evaluate(() => ({ viewport: window.innerWidth, content: document.documentElement.scrollWidth }));
      expect(widths.content, `${path} should not overflow at ${width}px`).toBeLessThanOrEqual(widths.viewport);
    }
  }
});

test("public account screens render without client-side or console errors", async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
  for (const path of ["/", "/auth/login", "/auth/register", "/auth/forgot-password", "/auth/check-email"]) {
    await page.goto(path);
    await expect(page.locator("body")).toBeVisible();
  }
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
