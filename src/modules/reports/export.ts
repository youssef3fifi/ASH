import type { XlsxSheet, XlsxCell } from "@/modules/inventory/xlsx";
import type { ReportAccess, ReportDefinition, Row } from "./definitions";
import { rangeLabel } from "./range";
import { buildTable, cellText, cellValue, isNumberColumn } from "./table";

export const TOTAL_LABEL = "الإجمالي";

/**
 * The Excel sheet of a report: a title line, the period, the headings, one
 * line per row and the totals line. Every figure is a number cell; the totals
 * are the same sums the screen shows.
 */
export function reportSheet(
  definition: ReportDefinition,
  rows: Row[],
  access: ReportAccess,
  range: { from: string; to: string },
  note?: string,
): XlsxSheet {
  const table = buildTable(definition, rows, access, { screen: false });
  const { columns } = table;
  const header: XlsxCell[] = columns.map((column) => column.label);
  const body = rows.map((row) =>
    columns.map((column) => cellValue(column, row)),
  );
  const hasTotals = table.totals.size > 0;
  const totals: XlsxCell[] = columns.map((column, index) =>
    table.totals.has(column.key)
      ? (table.totals.get(column.key) as number)
      : index === 0
        ? TOTAL_LABEL
        : null,
  );
  const title = [
    definition.title,
    definition.snapshot ? "الوضع الحالي" : rangeLabel(range),
    note,
  ]
    .filter(Boolean)
    .join(" — ");
  const sheetRows: XlsxCell[][] = [
    [title],
    [],
    header,
    ...body,
    ...(hasTotals ? [totals] : []),
  ];
  const widths = columns.map((column, index) =>
    Math.max(
      column.label.length + 2,
      isNumberColumn(column) ? 12 : 10,
      ...body.slice(0, 200).map((line) => String(line[index] ?? "").length + 2),
    ),
  );
  return {
    name: definition.title,
    rows: sheetRows,
    boldRows: new Set([0, 2, ...(hasTotals ? [sheetRows.length - 1] : [])]),
    moneyColumns: new Set(
      columns
        .map((column, index) => (column.kind === "money" ? index : -1))
        .filter((index) => index >= 0),
    ),
    widths,
    rightToLeft: true,
  };
}

/** The print page uses the same columns and totals, as Arabic text. */
export function printTable(
  definition: ReportDefinition,
  rows: Row[],
  access: ReportAccess,
) {
  const table = buildTable(definition, rows, access, { screen: false });
  return {
    ...table,
    cells: rows.map((row) =>
      table.columns.map((column) => cellText(column, row)),
    ),
  };
}

export function exportFileName(
  definition: ReportDefinition,
  range: { from: string; to: string },
) {
  const period =
    range.from === range.to ? range.from : `${range.from}_${range.to}`;
  return `ash-${definition.key.replace(/_/g, "-")}-${period}.xlsx`;
}
