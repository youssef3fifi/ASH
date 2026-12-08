import { expect, test } from "@playwright/test";

for (const path of [
  "/workspace/pos",
  "/workspace/sales",
  "/workspace/sales/shift",
  "/workspace/funds",
  "/receipt/0f8fad5b-d9cb-469f-a165-70867728950e",
]) {
  test(`signed-out visitors are sent to login from ${path}`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  });
}
