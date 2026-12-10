import { expect, test } from "@playwright/test";

for (const path of [
  "/workspace/money/handovers",
  "/workspace/money/expense",
  "/workspace/funds/owner",
  "/workspace/employees/commissions",
  "/workspace/sales/0f8fad5b-d9cb-469f-a165-70867728950e?tab=return",
  "/workspace/sales/0f8fad5b-d9cb-469f-a165-70867728950e?tab=warranty",
]) {
  test(`signed-out visitors are sent to login from ${path}`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  });
}
