import { BUSINESS_TIME_ZONE } from "@/lib/business-date";
import type {
  Column,
  ReportAccess,
  ReportDefinition,
  Row,
} from "./definitions";
import { formatDay } from "./range";

// One report as a table: the columns the employee may see, each cell as
// Arabic text for the screen and print, and as a plain value for Excel.
// Totals are added up here once, so every output shows the same figures.

export type CellValue = string | number | null;

export type ReportTable = {
  columns: Column[];
  rows: Row[];
  totals: Map<string, number>;
};

/** Totals in ten-thousandths, so many money values add up without drift. */
const SCALE = 10_000;

export function toNumber(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

export function addUp(values: unknown[]) {
  let sum = 0;
  for (const value of values) {
    const number = toNumber(value);
    if (number !== null) sum += Math.round(number * SCALE);
  }
  return sum / SCALE;
}

export function visibleColumns(
  definition: ReportDefinition,
  access: ReportAccess,
  { screen }: { screen: boolean },
) {
  return definition.columns.filter(
    (column) =>
      (column.gate !== "cost" || access.costs) &&
      (column.gate !== "profit" || access.profits) &&
      (!screen || !column.exportOnly),
  );
}

export function buildTable(
  definition: ReportDefinition,
  rows: Row[],
  access: ReportAccess,
  { screen }: { screen: boolean },
): ReportTable {
  const columns = visibleColumns(definition, access, { screen });
  const totals = new Map<string, number>();
  for (const column of columns)
    if (column.total)
      totals.set(column.key, addUp(rows.map((row) => row[column.key])));
  return { columns, rows, totals };
}

const quantityFormat = new Intl.NumberFormat("ar-EG", {
  maximumFractionDigits: 3,
});
const moneyFormat = new Intl.NumberFormat("ar-EG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const timeFormat = new Intl.DateTimeFormat("ar-EG", {
  timeZone: BUSINESS_TIME_ZONE,
  dateStyle: "medium",
  timeStyle: "short",
});
const isoTime = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatAmount(value: number) {
  return moneyFormat.format(value);
}

/** The Arabic text of one number in a column. */
export function formatNumber(column: Column, value: number) {
  switch (column.kind) {
    case "money":
      return moneyFormat.format(value);
    case "percent":
      return `${quantityFormat.format(value)}٪`;
    default:
      return quantityFormat.format(value);
  }
}

function isNumeric(column: Column) {
  return (
    column.kind === "money" ||
    column.kind === "quantity" ||
    column.kind === "count" ||
    column.kind === "percent"
  );
}

/** The cell as people read it on the screen and on paper. */
export function cellText(column: Column, row: Row): string {
  if (column.text) return column.text(row);
  const value = row[column.key];
  if (value === null || value === undefined || value === "") return "—";
  if (isNumeric(column)) {
    const number = toNumber(value);
    return number === null ? "—" : formatNumber(column, number);
  }
  if (column.kind === "day") return formatDay(String(value));
  if (column.kind === "time") {
    const date = new Date(String(value));
    return Number.isNaN(date.getTime()) ? "—" : timeFormat.format(date);
  }
  const code = String(value);
  return column.values?.[code] ?? code;
}

/** The cell for Excel: numbers stay numbers, times are Cairo local. */
export function cellValue(column: Column, row: Row): CellValue {
  const value = row[column.key];
  if (isNumeric(column)) return toNumber(value);
  if (column.text) return column.text(row);
  if (value === null || value === undefined || value === "") return null;
  if (column.kind === "day") return String(value).slice(0, 10);
  if (column.kind === "time") {
    const date = new Date(String(value));
    return Number.isNaN(date.getTime())
      ? null
      : isoTime.format(date).replace(",", "");
  }
  const code = String(value);
  return column.values?.[code] ?? code;
}

export function isNumberColumn(column: Column) {
  return isNumeric(column);
}
