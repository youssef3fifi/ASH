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
      page.getByRole("heading", { name: "تسجيل دخول الموظفين" }),
    ).toBeVisible();
  }
});

test("forgot password opens recovery by code", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "نسيت كلمة المرور؟" }).click();
  await expect(
    page.getByRole("heading", { name: "استرجاع حساب المدير" }),
  ).toBeVisible();
  await expect(page.locator("input[name=code]")).toBeVisible();
  const emailLink = await page.goto("/auth/recovery");
  expect(emailLink?.status()).toBe(404);
});
