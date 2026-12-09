import { expect, test } from "@playwright/test";

test("cashier can navigate and get Arabic opening balance feedback by keyboard", async ({
  page,
}) => {
  await page.goto("/preview/cashier");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar-EG");
  await expect(page.getByRole("heading", { name: "فتح وردية" })).toBeVisible();

  const balance = page.getByRole("textbox", { name: "رصيد بداية الوردية" });
  const submit = page.getByRole("button", { name: "تحقق من الرصيد" });
  // The header's home link comes first, then the balance field.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "الرئيسية" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(balance).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(submit).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "اكتب رصيد بداية الوردية",
  );
  await expect(balance).toBeFocused();
  await balance.fill("٥٠٠");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("المبلغ صحيح. دي معاينة.");
});

test("technician sees the agreed empty state on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 });
  await page.goto("/preview/technician");
  await expect(
    page.getByRole("heading", { name: "طلبات الصيانة" }),
  ).toBeVisible();
  await expect(
    page.getByText("مفيش طلبات صيانة متسندة ليك دلوقتي"),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
});

test("signed-out visitors land on the login page from the root", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "تسجيل الدخول", level: 1 }),
  ).toBeVisible();
});

test("preview links stay reachable in development", async ({ page }) => {
  await page.goto("/preview");
  await expect(page.getByRole("link", { name: /فتح وردية/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /طلبات الصيانة/ })).toBeVisible();
});
