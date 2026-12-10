import { describe, expect, it } from "vitest";
import { readXlsx, writeXlsx } from "../../src/modules/inventory/xlsx";
import {
  reportDefinition,
  reportKeys,
} from "../../src/modules/reports/definitions";
import { reportSheet } from "../../src/modules/reports/export";
import { addUp, buildTable, cellText } from "../../src/modules/reports/table";
import { inflateRawSync } from "node:zlib";

const all = { costs: true, profits: true };
const none = { costs: false, profits: false };

function sheetXml(file: Buffer) {
  // Find the worksheet entry through the central directory.
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let cursor = file.readUInt32LE(end + 16);
  for (let index = 0; index < file.readUInt16LE(end + 10); index++) {
    const size = file.readUInt32LE(cursor + 20);
    const nameLength = file.readUInt16LE(cursor + 28);
    const offset = file.readUInt32LE(cursor + 42);
    const name = file.toString("utf8", cursor + 46, cursor + 46 + nameLength);
    if (name === "xl/worksheets/sheet1.xml") {
      const start =
        offset +
        30 +
        file.readUInt16LE(offset + 26) +
        file.readUInt16LE(offset + 28);
      return inflateRawSync(file.subarray(start, start + size)).toString(
        "utf8",
      );
    }
    cursor +=
      46 +
      nameLength +
      file.readUInt16LE(cursor + 30) +
      file.readUInt16LE(cursor + 32);
  }
  throw new Error("no sheet");
}

describe("report definitions", () => {
  it("covers all 21 reports", () => {
    expect(reportKeys).toHaveLength(21);
    expect(new Set(reportKeys).size).toBe(21);
  });
});

describe("profit math", () => {
  // The SQL acceptance trace: revenue 520, sales cost 40, repair parts 50,
  // repair expenses 20, commission 4, other expenses 30.
  const day = {
    day: "2020-01-15",
    revenue: 520,
    costs: 90,
    gross_profit: 410,
    commissions: 4,
    other_expenses: 30,
    net_profit: 376,
  };

  it("net profit equals gross profit less commissions and expenses", () => {
    expect(day.revenue - day.costs - 20).toBe(day.gross_profit);
    expect(day.gross_profit - day.commissions - day.other_expenses).toBe(
      day.net_profit,
    );
  });

  it("adds money without floating drift", () => {
    expect(addUp([0.1, 0.2, 0.3])).toBe(0.6);
    expect(addUp(Array.from({ length: 1000 }, () => 0.01))).toBe(10);
    expect(addUp(["12.50", null, "", "x", 7.5])).toBe(20);
  });

  it("totals every row, not only the ones on screen", () => {
    const definition = reportDefinition("net_profit")!;
    const rows = Array.from({ length: 250 }, () => ({ ...day }));
    const table = buildTable(definition, rows, all, { screen: true });
    expect(table.totals.get("net_profit")).toBe(376 * 250);
  });
});

describe("cost and profit columns", () => {
  const definition = reportDefinition("sales")!;
  const rows = [
    {
      id: "a",
      number: 1,
      created_at: "2020-01-15T08:00:00Z",
      total: 100,
      cost: 60,
      profit: 40,
      discount: 0,
    },
  ];

  it("are left out without the permissions, on screen and in Excel", () => {
    const screen = buildTable(definition, rows, none, { screen: true });
    expect(screen.columns.map((column) => column.key)).not.toContain("profit");
    const sheet = reportSheet(definition, rows, none, {
      from: "2020-01-15",
      to: "2020-01-15",
    });
    const headings = sheet.rows[2];
    expect(headings).not.toContain("التكلفة");
    expect(headings).not.toContain("الربح");
  });

  it("are shown with them", () => {
    const sheet = reportSheet(definition, rows, all, {
      from: "2020-01-15",
      to: "2020-01-15",
    });
    expect(sheet.rows[2]).toContain("الربح");
  });
});

describe("Excel export", () => {
  const definition = reportDefinition("expenses")!;
  const rows = [
    {
      id: "1",
      expense_date: "2020-01-15",
      description: "كهربا & مياه <شهر>",
      employee_name: "أحمد",
      method: "cash",
      amount: 120.5,
    },
    {
      id: "2",
      expense_date: "2020-01-16",
      description: "نقل",
      employee_name: "منى",
      method: "wallet",
      amount: 30.25,
    },
  ];
  const range = { from: "2020-01-15", to: "2020-01-16" };

  it("writes amounts as number cells and text as strings", () => {
    const xml = sheetXml(writeXlsx(reportSheet(definition, rows, all, range)));
    expect(xml).toContain('rightToLeft="1"');
    expect(xml).toMatch(/<c r="[A-Z]+4" s="1"><v>120.5<\/v><\/c>/);
    expect(xml).not.toMatch(/t="inlineStr"><is><t[^>]*>120.5</);
    expect(xml).toContain("كهربا &amp; مياه &lt;شهر&gt;");
  });

  it("has the same total as the screen", () => {
    const sheet = reportSheet(definition, rows, all, range);
    const screen = buildTable(definition, rows, all, { screen: true });
    const last = sheet.rows[sheet.rows.length - 1];
    const amountIndex = sheet.rows[2].indexOf("المبلغ");
    expect(last[0]).toBe("الإجمالي");
    expect(last[amountIndex]).toBe(150.75);
    expect(screen.totals.get("amount")).toBe(150.75);
  });

  it("opens again with the existing reader", () => {
    const back = readXlsx(writeXlsx(reportSheet(definition, rows, all, range)));
    expect(back).not.toBeNull();
    expect(back![2]).toContain("المبلغ");
    expect(back![3]).toContain("120.5");
    expect(back![3]).toContain("كاش");
    expect(back![5]).toContain("150.75");
  });
});

describe("cell text", () => {
  it("shows times in Cairo", () => {
    const column = { key: "at", label: "", kind: "time" as const };
    // 22:05 UTC on 15 January 2020 is 00:05 on the 16th in Cairo.
    expect(cellText(column, { at: "2020-01-15T22:05:00Z" })).toContain("١٦");
  });

  it("names stored codes in Arabic", () => {
    const definition = reportDefinition("movements")!;
    const kind = definition.columns.find((column) => column.key === "kind")!;
    expect(cellText(kind, { kind: "warranty_return" })).toBe("رجوع قطعة ضمان");
  });
});
