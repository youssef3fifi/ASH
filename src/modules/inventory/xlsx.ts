import { inflateRawSync } from "node:zlib";

// A small reader for the first worksheet of an .xlsx file, so the opening
// stock import needs no spreadsheet dependency. It reads shared strings,
// inline strings and numbers, which is what Excel writes for a plain table.

type ZipEntry = { name: string; method: number; offset: number; size: number };

function zipEntries(data: Buffer) {
  let end = -1;
  for (
    let index = data.length - 22;
    index >= Math.max(0, data.length - 65_557);
    index--
  ) {
    if (data.readUInt32LE(index) === 0x06054b50) {
      end = index;
      break;
    }
  }
  if (end < 0) return null;
  const count = data.readUInt16LE(end + 10);
  let cursor = data.readUInt32LE(end + 16);
  const entries = new Map<string, ZipEntry>();
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > data.length || data.readUInt32LE(cursor) !== 0x02014b50)
      return null;
    const method = data.readUInt16LE(cursor + 10);
    const size = data.readUInt32LE(cursor + 20);
    const nameLength = data.readUInt16LE(cursor + 28);
    const extraLength = data.readUInt16LE(cursor + 30);
    const commentLength = data.readUInt16LE(cursor + 32);
    const offset = data.readUInt32LE(cursor + 42);
    const name = data.toString("utf8", cursor + 46, cursor + 46 + nameLength);
    entries.set(name, { name, method, offset, size });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

function readEntry(data: Buffer, entry: ZipEntry | undefined) {
  if (!entry || entry.offset + 30 > data.length) return null;
  if (data.readUInt32LE(entry.offset) !== 0x04034b50) return null;
  const start =
    entry.offset +
    30 +
    data.readUInt16LE(entry.offset + 26) +
    data.readUInt16LE(entry.offset + 28);
  const raw = data.subarray(start, start + entry.size);
  if (entry.method === 0) return raw.toString("utf8");
  if (entry.method === 8) {
    return inflateRawSync(raw, { maxOutputLength: 50_000_000 }).toString(
      "utf8",
    );
  }
  return null;
}

function decodeXml(text: string) {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([\da-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, decimal: string) =>
      String.fromCodePoint(Number(decimal)),
    )
    .replace(/&amp;/g, "&");
}

function textRuns(xml: string) {
  return [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
    .map((match) => decodeXml(match[1]))
    .join("");
}

function columnIndex(reference: string) {
  const letters = /^[A-Z]+/.exec(reference)?.[0] ?? "A";
  let index = 0;
  for (const letter of letters) index = index * 26 + letter.charCodeAt(0) - 64;
  return index - 1;
}

export function readXlsx(data: Buffer): string[][] | null {
  const entries = zipEntries(data);
  if (!entries) return null;
  const workbook = readEntry(data, entries.get("xl/workbook.xml"));
  const relations = readEntry(data, entries.get("xl/_rels/workbook.xml.rels"));
  let sheetPath = "xl/worksheets/sheet1.xml";
  const firstSheet = workbook
    ? /<sheet\b[^>]*\br:id="([^"]+)"/.exec(workbook)?.[1]
    : undefined;
  if (firstSheet && relations) {
    const target =
      new RegExp(
        `<Relationship\\b[^>]*Id="${firstSheet}"[^>]*Target="([^"]+)"`,
      ).exec(relations)?.[1] ??
      new RegExp(
        `<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${firstSheet}"`,
      ).exec(relations)?.[1];
    if (target)
      sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
  }
  const sheet = readEntry(data, entries.get(sheetPath));
  if (!sheet) return null;
  const sharedXml = readEntry(data, entries.get("xl/sharedStrings.xml")) ?? "";
  const shared = [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((match) =>
    textRuns(match[1]),
  );

  const rows: string[][] = [];
  for (const rowMatch of sheet.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const rowNumber = Number(
      /\br="(\d+)"/.exec(rowMatch[1])?.[1] ?? rows.length + 1,
    );
    const cells: string[] = [];
    for (const cell of rowMatch[2].matchAll(
      /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
    )) {
      const attributes = cell[1];
      const body = cell[2] ?? "";
      const reference = /\br="([A-Z]+)\d+"/.exec(attributes)?.[1] ?? "";
      const type = /\bt="([^"]+)"/.exec(attributes)?.[1];
      const value = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let text = "";
      if (type === "s" && value !== undefined)
        text = shared[Number(value)] ?? "";
      else if (type === "inlineStr") text = textRuns(body);
      else if (value !== undefined) text = decodeXml(value);
      cells[reference ? columnIndex(reference) : cells.length] = text.trim();
    }
    rows[rowNumber - 1] = Array.from(cells, (cell) => cell ?? "");
  }
  return Array.from(rows, (row) => row ?? []);
}

/** Splits CSV text, honouring quoted fields. Excel's Arabic CSV may use ";". */
export function readCsv(text: string): string[][] {
  const content = text.replace(/^﻿/, "");
  const firstLine = content.split(/\r?\n/, 1)[0] ?? "";
  const separator =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0)
      ? ";"
      : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < content.length; index++) {
    const char = content[index];
    if (quoted) {
      if (char === '"' && content[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === separator) {
      row.push(field.trim());
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && content[index + 1] === "\n") index++;
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (field || row.length) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows;
}
