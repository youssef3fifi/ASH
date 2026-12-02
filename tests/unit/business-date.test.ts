import { describe, expect, it } from "vitest";
import { cairoBusinessDate } from "../../src/lib/business-date";

describe("Cairo business date", () => {
  it.each([
    ["2026-12-01T21:59:59.999Z", "2026-12-01"],
    ["2026-12-01T22:00:00.000Z", "2026-12-02"],
    ["2026-07-14T20:59:59.999Z", "2026-07-14"],
    ["2026-07-14T21:00:00.000Z", "2026-07-15"],
  ])("formats %s as %s", (input, expected) => {
    expect(cairoBusinessDate(new Date(input))).toBe(expected);
  });
});
