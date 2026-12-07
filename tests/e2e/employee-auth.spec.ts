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

test("shows recovery and rejects a callback without a code", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "نسيت كلمة المرور؟" }).click();
  await expect(
    page.getByRole("heading", { name: "استرجاع كلمة المرور" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "المدير: استرجع حسابك بكود الاسترجاع" })
    .click();
  await expect(
    page.getByRole("heading", { name: "استرجاع حساب المدير" }),
  ).toBeVisible();
  await page.goto("/auth/recovery");
  await expect(page.getByRole("status")).toHaveText(
    "رابط الاسترجاع غير صالح. اطلب رابط جديد.",
  );
});
