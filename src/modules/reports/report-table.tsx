import Link from "next/link";
import { cn } from "@/lib/utils";
import type { ReportDefinition } from "./definitions";
import { TOTAL_LABEL } from "./export";
import {
  cellText,
  formatNumber,
  isNumberColumn,
  type ReportTable as Table,
} from "./table";

/** The most rows drawn on the screen; totals still cover every row. */
export const SCREEN_ROWS = 200;

export function ReportTable({
  definition,
  table,
}: {
  definition: ReportDefinition;
  table: Table;
}) {
  const { columns, rows, totals } = table;
  const shown = rows.slice(0, SCREEN_ROWS);
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
      <table className="w-full min-w-[32rem] text-sm">
        <thead className="bg-surface text-muted-foreground">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  "px-3 py-3 text-start font-bold whitespace-nowrap",
                  isNumberColumn(column) && "text-end",
                )}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, index) => {
            const href = definition.rowLink?.(row) ?? null;
            return (
              <tr
                key={`${String(row.id ?? "")}-${index}`}
                className="border-t border-border"
              >
                {columns.map((column, columnIndex) => {
                  const value = cellText(column, row);
                  const link =
                    column.link?.(row) ?? (columnIndex === 0 ? href : null);
                  return (
                    <td
                      key={column.key}
                      className={cn(
                        "px-3 py-2.5 align-top",
                        isNumberColumn(column) &&
                          "text-end tabular-nums whitespace-nowrap",
                        columnIndex === 0 && "font-bold",
                      )}
                    >
                      {link ? (
                        <Link
                          href={link}
                          className="text-primary underline-offset-4 hover:underline"
                        >
                          {value}
                        </Link>
                      ) : (
                        value
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
        {totals.size > 0 && rows.length > 0 && (
          <tfoot className="border-t-2 border-border bg-surface font-extrabold">
            <tr>
              {columns.map((column, index) => (
                <td
                  key={column.key}
                  className={cn(
                    "px-3 py-3",
                    isNumberColumn(column) &&
                      "text-end tabular-nums whitespace-nowrap",
                  )}
                >
                  {totals.has(column.key)
                    ? formatNumber(column, totals.get(column.key) as number)
                    : index === 0
                      ? TOTAL_LABEL
                      : ""}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
