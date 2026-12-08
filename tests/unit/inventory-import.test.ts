import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { importRows } from "../../src/modules/inventory/import";
import { readCsv, readXlsx } from "../../src/modules/inventory/xlsx";

const references = {
  units: [
    { id: 1, name: "قطعة", code: "piece" },
    { id: 2, name: "متر", code: "meter" },
    { id: 5, name: "لفة", code: "roll" },
  ],
  priceLists: [
    { id: 1, name: "قطاعي", code: "retail" },
    { id: 2, name: "فنيين", code: "technician" },
  ],
  products: [{ id: "11111111-1111-4111-8111-111111111111", sku: "ASH-00001" }],
  categories: [{ id: "22222222-2222-4222-8222-222222222222", name: "كباسات" }],
};

/** Builds a minimal .xlsx (zip) in memory. */
function zip(files: Record<string, string>) {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(content));
    const nameBytes = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, data);
    centrals.push(central, nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

describe("opening stock import", () => {
  it("reads the first worksheet of an xlsx file", () => {
    const file = zip({
      "xl/workbook.xml":
        '<workbook><sheets><sheet name="رصيد" r:id="rId1"/></sheets></workbook>',
      "xl/_rels/workbook.xml.rels":
        '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      "xl/sharedStrings.xml":
        "<sst><si><t>الاسم</t></si><si><t>كابل &amp; سلك</t></si></sst>",
      "xl/worksheets/sheet1.xml":
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>الكمية</t></is></c></row>' +
        '<row r="2"><c r="A2" t="s"><v>1</v></c><c r="C2"><v>2.5</v></c></row></sheetData></worksheet>',
    });
    expect(readXlsx(file)).toEqual([
      ["الاسم", "", "الكمية"],
      ["كابل & سلك", "", "2.5"],
    ]);
  });

  it("reads quoted and semicolon CSV", () => {
    expect(readCsv('﻿a;b\r\n"x;1";"he said ""hi"""\n')).toEqual([
      ["a", "b"],
      ["x;1", 'he said "hi"'],
    ]);
  });

  it("maps rows to existing products or new product payloads", () => {
    const result = importRows(
      [
        [
          "الكود",
          "الاسم",
          "التصنيف",
          "الوحدة",
          "الكمية",
          "التكلفة",
          "سعر قطاعي",
          "فنيين",
          "الحد الأدنى",
        ],
        ["ash-00001", "", "", "", "١٠", "2000", "", "", ""],
        ["", "كابل 3×2.5", "", "لفة", "1", "1500", "25", "22", "20"],
        ["", "", "", "", "", "", "", "", ""],
        ["", "كباس 1.5 حصان", "كباسات", "قطعة", "2", "1800", "", "", ""],
      ],
      references,
    );
    expect(result).toEqual({
      rows: [
        {
          row: 2,
          product_id: "11111111-1111-4111-8111-111111111111",
          unit_id: null,
          quantity: 10,
          unit_cost: 2000,
        },
        {
          row: 3,
          product: {
            name: "كابل 3×2.5",
            sku: null,
            base_unit_id: 5,
            category_id: null,
            min_price: 20,
            prices: { "1": 25, "2": 22 },
          },
          unit_id: 5,
          quantity: 1,
          unit_cost: 1500,
        },
        {
          row: 5,
          product: {
            name: "كباس 1.5 حصان",
            sku: null,
            base_unit_id: 1,
            category_id: "22222222-2222-4222-8222-222222222222",
            min_price: "",
            prices: {},
          },
          unit_id: 1,
          quantity: 2,
          unit_cost: 1800,
        },
      ],
    });
  });

  it("names the first bad row", () => {
    expect(
      importRows(
        [
          ["الاسم", "الكمية", "التكلفة"],
          ["كابل", "1", "10"],
        ],
        references,
      ),
    ).toEqual({
      error: "unit",
      row: 2,
    });
    expect(
      importRows(
        [
          ["الاسم", "الوحدة", "الكمية", "التكلفة"],
          ["كابل", "متر", "0", "10"],
        ],
        references,
      ),
    ).toEqual({ error: "quantity", row: 2 });
    expect(importRows([["اسم"], ["x"]], references)).toEqual({
      error: "header",
      row: 1,
    });
  });
});
