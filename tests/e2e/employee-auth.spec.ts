import { expect, test } from "@playwright/test";

test("protects employee and administrator routes when signed out", async ({
  page,
}) => {
  for (const path of [
    "/workspace",
    "/workspace/employees",
    "/update-password",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: "تسجيل الدخول", level: 1 }),
    ).toBeVisible();
  }
});

test("forgot password opens recovery by code", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "نسيت كلمة المرور؟" }).click();
  // The first visit compiles the page in development, which can take a while.
  await expect(page).toHaveURL(/\/recover$/, { timeout: 60_000 });
  await expect(
    page.getByRole("heading", { name: "استرجاع حساب المدير" }),
  ).toBeVisible();
  await expect(page.locator("input[name=code]")).toBeVisible();
  const emailLink = await page.goto("/auth/recovery");
  expect(emailLink?.status()).toBe(404);
});
