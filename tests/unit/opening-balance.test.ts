import { expect, it } from "vitest";
import { validateOpeningBalance } from "../../src/modules/shifts/opening-balance";

it.each(["0", "500", "٥٠٠٫٢٥", "۵۰۰.۲۵"])("accepts %s", (amount) => {
  expect(validateOpeningBalance(amount)).toBeNull();
});

it.each(["", "-1", "2.125", "1e2", "مائة"])("rejects %j", (amount) => {
  expect(validateOpeningBalance(amount)).toBeTruthy();
});
