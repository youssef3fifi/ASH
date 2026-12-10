import { expect, test } from "@playwright/test";

for (const path of [
  "/workspace/reports",
  "/workspace/reports/sales?range=week",
  "/workspace/reports/net_profit",
  "/workspace/notifications",
  "/print/report/sales",
]) {
  test(`signed-out visitors are sent to login from ${path}`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  });
}

test("the Excel export refuses signed-out visitors", async ({ request }) => {
  const response = await request.get("/workspace/reports/sales/xlsx");
  expect(response.status()).toBe(401);
});

test("the dashboard and a report fit a 375px phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/preview/reports");
  await expect(
    page.getByRole("heading", { name: "لوحة المدير (معاينة)", level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /الإيراد/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "الشهر ده" })).toBeVisible();
  // The page itself never scrolls sideways; only the report table may.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: "الشهر ده" }).click();
  await expect(page).toHaveURL(/range=month/, { timeout: 60_000 });
  await expect(page.getByRole("link", { name: "الشهر ده" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.screenshot({
    path: "test-results/reports-375.png",
    fullPage: true,
  });
});
