import { describe, expect, it } from "vitest";
import {
  MAX_RANGE_DAYS,
  addDays,
  rangeQuery,
  resolveRange,
  weekStart,
} from "../../src/modules/reports/range";

describe("report ranges are Cairo days", () => {
  it("counts 00:30 in Cairo as the new day, not the UTC one", () => {
    // 22:30 UTC on 14 January is 00:30 on 15 January in Cairo (UTC+2).
    const range = resolveRange({}, new Date("2027-01-14T22:30:00Z"));
    expect(range).toMatchObject({
      preset: "today",
      from: "2027-01-15",
      to: "2027-01-15",
    });
  });

  it("keeps 23:59 in Cairo on the same day", () => {
    const range = resolveRange({}, new Date("2027-01-15T21:59:00Z"));
    expect(range.from).toBe("2027-01-15");
  });

  it("uses Cairo summer time", () => {
    // Cairo is UTC+3 in July: 21:00 UTC is already the next day.
    expect(resolveRange({}, new Date("2026-07-14T21:00:00Z")).from).toBe(
      "2026-07-15",
    );
  });

  it("gives yesterday across a month end", () => {
    expect(
      resolveRange({ range: "yesterday" }, new Date("2027-03-01T08:00:00Z")),
    ).toMatchObject({
      from: "2027-02-28",
      to: "2027-02-28",
    });
  });

  it("starts the week on Saturday", () => {
    expect(weekStart("2027-01-15")).toBe("2027-01-09"); // Friday → Saturday before
    expect(weekStart("2027-01-16")).toBe("2027-01-16"); // Saturday itself
    expect(weekStart("2027-01-17")).toBe("2027-01-16"); // Sunday
    const range = resolveRange(
      { range: "week" },
      new Date("2027-01-17T10:00:00Z"),
    );
    expect(range).toMatchObject({ from: "2027-01-16", to: "2027-01-17" });
  });

  it("starts the month on the first", () => {
    expect(
      resolveRange({ range: "month" }, new Date("2027-01-17T10:00:00Z")),
    ).toMatchObject({
      from: "2027-01-01",
      to: "2027-01-17",
    });
  });

  it("accepts a custom range in order", () => {
    expect(
      resolveRange({ range: "custom", from: "2027-01-01", to: "2027-01-31" }),
    ).toMatchObject({
      preset: "custom",
      from: "2027-01-01",
      to: "2027-01-31",
      invalid: false,
    });
  });

  it.each([
    ["reversed", { from: "2027-02-01", to: "2027-01-01" }],
    ["not a date", { from: "2027-02-30", to: "2027-03-01" }],
    ["garbage", { from: "x", to: "y" }],
    [
      "too long",
      { from: "2020-01-01", to: addDays("2020-01-01", MAX_RANGE_DAYS + 1) },
    ],
  ])("falls back to today for a %s custom range", (_, params) => {
    const range = resolveRange(
      { range: "custom", ...params },
      new Date("2027-01-15T10:00:00Z"),
    );
    expect(range).toMatchObject({
      from: "2027-01-15",
      to: "2027-01-15",
      invalid: true,
    });
  });

  it("keeps the range in links", () => {
    expect(rangeQuery({ preset: "week", from: "a", to: "b" })).toBe(
      "range=week",
    );
    expect(
      rangeQuery({ preset: "custom", from: "2027-01-01", to: "2027-01-02" }),
    ).toBe("range=custom&from=2027-01-01&to=2027-01-02");
  });
});
