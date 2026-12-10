import { describe, expect, it } from "vitest";
import {
  daysBetween,
  parseDate,
  parseDays,
  parsePlan,
  parseReturnLines,
  parseSplit,
} from "../../src/modules/money/payload";

const tech1 = "0f8fad5b-d9cb-469f-a165-70867728950e";
const tech2 = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

describe("return lines", () => {
  it("keeps only the lines with a quantity", () => {
    const result = parseReturnLines([
      { lineId: "11", quantity: "٢", condition: "good", serials: "" },
      { lineId: "12", quantity: "", condition: "good", serials: "" },
      { lineId: "13", quantity: "1", condition: "damaged", serials: "S-1" },
    ]);
    expect(result).toEqual({
      ok: true,
      lines: [
        { line_id: 11, quantity: 2, condition: "good", serials: [] },
        { line_id: 13, quantity: 1, condition: "damaged", serials: ["S-1"] },
      ],
    });
  });

  it("asks for at least one quantity", () => {
    expect(
      parseReturnLines([
        { lineId: "11", quantity: " ", condition: "good", serials: "" },
      ]),
    ).toEqual({ ok: false, status: "nothing_selected" });
  });

  it("refuses a bad quantity, line or condition", () => {
    expect(
      parseReturnLines([
        { lineId: "11", quantity: "-1", condition: "good", serials: "" },
      ]),
    ).toEqual({ ok: false, status: "invalid_quantity" });
    expect(
      parseReturnLines([
        { lineId: "x", quantity: "1", condition: "good", serials: "" },
      ]),
    ).toEqual({ ok: false, status: "invalid_quantity" });
    expect(
      parseReturnLines([
        { lineId: "11", quantity: "1", condition: "lost", serials: "" },
      ]),
    ).toEqual({ ok: false, status: "invalid" });
  });
});

describe("commission split", () => {
  it("accepts shares adding up to 100", () => {
    expect(
      parseSplit([
        { technicianId: tech1, percent: "٧٠" },
        { technicianId: tech2, percent: "30" },
        { technicianId: "", percent: "" },
      ]),
    ).toEqual({
      ok: true,
      shares: [
        { technician_id: tech1, percent: 70 },
        { technician_id: tech2, percent: 30 },
      ],
    });
    expect(
      parseSplit([
        { technicianId: tech1, percent: "33.33" },
        { technicianId: tech2, percent: "66.67" },
      ]).ok,
    ).toBe(true);
  });

  it("treats all-empty rows as no split", () => {
    expect(parseSplit([{ technicianId: "", percent: "" }])).toEqual({
      ok: true,
      shares: [],
    });
  });

  it("refuses a total other than 100, a repeat or a missing technician", () => {
    expect(
      parseSplit([
        { technicianId: tech1, percent: "70" },
        { technicianId: tech2, percent: "20" },
      ]),
    ).toEqual({ ok: false, status: "invalid_split" });
    expect(
      parseSplit([
        { technicianId: tech1, percent: "50" },
        { technicianId: tech1, percent: "50" },
      ]),
    ).toEqual({ ok: false, status: "invalid_split" });
    expect(parseSplit([{ technicianId: "", percent: "100" }])).toEqual({
      ok: false,
      status: "invalid_technician",
    });
  });
});

describe("pay plan", () => {
  it("drops the percent for salary only and the salary for commission only", () => {
    expect(
      parsePlan({
        payType: "salary",
        percent: "10",
        salary: "5000",
        note: null,
      }),
    ).toEqual({
      ok: true,
      plan: {
        pay_type: "salary",
        commission_percent: 0,
        salary: 5000,
        note: null,
      },
    });
    expect(
      parsePlan({
        payType: "commission",
        percent: "12.5",
        salary: "5000",
        note: null,
      }),
    ).toEqual({
      ok: true,
      plan: {
        pay_type: "commission",
        commission_percent: 12.5,
        salary: null,
        note: null,
      },
    });
  });

  it("refuses a percent above 100 or a missing one", () => {
    expect(
      parsePlan({
        payType: "commission",
        percent: "120",
        salary: "",
        note: null,
      }),
    ).toEqual({ ok: false, status: "invalid_percent" });
    expect(
      parsePlan({
        payType: "salary_commission",
        percent: "",
        salary: "100",
        note: null,
      }),
    ).toEqual({ ok: false, status: "invalid_percent" });
    expect(
      parsePlan({ payType: "bonus", percent: "1", salary: "", note: null }),
    ).toEqual({ ok: false, status: "invalid" });
  });
});

describe("days and dates", () => {
  it("reads warranty days", () => {
    expect(parseDays("٩٠")).toBe(90);
    expect(parseDays("")).toBeNull();
    expect(parseDays("3651")).toBeUndefined();
    expect(parseDays("1.5")).toBeUndefined();
  });

  it("reads a real calendar date", () => {
    expect(parseDate("2026-12-10")).toBe("2026-12-10");
    expect(parseDate("")).toBeNull();
    expect(parseDate("2026-02-30")).toBeUndefined();
  });

  it("counts calendar days for the return window", () => {
    expect(daysBetween("2026-11-26", "2026-12-10")).toBe(14);
    expect(daysBetween("2026-12-10", "2026-12-10")).toBe(0);
  });
});
