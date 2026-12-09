import { expect, test } from "@playwright/test";

for (const path of [
  "/workspace/maintenance",
  "/workspace/maintenance/home-visits",
  "/workspace/maintenance/new",
  "/workspace/maintenance/parts",
  "/workspace/maintenance/settings",
  "/workspace/maintenance/jobs/0f8fad5b-d9cb-469f-a165-70867728950e",
  "/workspace/maintenance/jobs/0f8fad5b-d9cb-469f-a165-70867728950e/bill",
  "/workspace/maintenance/invoices/0f8fad5b-d9cb-469f-a165-70867728950e",
  "/workspace/customers",
  "/workspace/customers/new",
  "/workspace/customers/debts",
  "/workspace/customers/complaints",
  "/workspace/customers/requests",
  "/workspace/tasks",
  "/receipt/repair/0f8fad5b-d9cb-469f-a165-70867728950e",
]) {
  test(`signed-out visitors are sent to login from ${path}`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  });
}
