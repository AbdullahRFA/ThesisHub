import { expect, test } from "@playwright/test";

test("login continues to the Google authorization page", async ({ page }) => {
  await page.route("**/api/auth/google", async (route) => {
    expect(route.request().method()).toBe("POST");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ redirectTo: "https://accounts.google.com/o/oauth2/v2/auth?client_id=demo" }),
    });
  });
  await page.route("https://accounts.google.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "OAuth provider mock" }));

  await page.goto("/auth/login");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page).toHaveURL(/accounts\.google\.com\/o\/oauth2\/v2\/auth/);
});

test("login shows a recoverable message when OAuth returns an invalid redirect", async ({ page }) => {
  await page.route("**/api/auth/google", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ redirectTo: "javascript:alert(1)" }),
  }));

  await page.goto("/auth/login");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByText("Google sign-in could not start. Please try again.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
});
