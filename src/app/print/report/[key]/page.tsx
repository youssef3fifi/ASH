import { loadShopSettings } from "@/modules/sales/queries";
import { requireReport } from "@/modules/reports/access";
import { printTable, TOTAL_LABEL } from "@/modules/reports/export";
import { loadReport, readFilters } from "@/modules/reports/queries";
import { rangeLabel, resolveRange } from "@/modules/reports/range";
import { reportMessage } from "@/modules/reports/labels";
import { formatNumber, isNumberColumn } from "@/modules/reports/table";
import { PrintButton, PrintOnLoad } from "@/modules/sales/print-on-load";

export const metadata = { title: "طباعة تقرير" };

type Params = Record<string, string | string[] | undefined>;

const printedAt = new Intl.DateTimeFormat("ar-EG", {
  timeZone: "Africa/Cairo",
  dateStyle: "medium",
  timeStyle: "short",
});

/**
 * A report on plain A4 pages, right to left in the Cairo font. People save it
 * with the browser's «Save as PDF». It shows every row and all the columns the
 * Excel file has, with the same totals.
 */
export default async function PrintReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<Params>;
}) {
  const [{ key }, query] = await Promise.all([params, searchParams]);
  const { supabase, definition, access } = await requireReport(key);
  const flat = Object.fromEntries(
    Object.entries(query).map(([name, value]) => [
      name,
      Array.isArray(value) ? value[0] : value,
    ]),
  );
  const range = resolveRange(flat);
  const [result, shop] = await Promise.all([
    loadReport(supabase, definition, range, readFilters(definition, query)),
    loadShopSettings(supabase),
  ]);
  const table = result.ok ? printTable(definition, result.rows, access) : null;
  const wide = (table?.columns.length ?? 0) > 6;

  return (
    <main className="report-print mx-auto max-w-[297mm] bg-white p-6 text-[11px] leading-snug text-black">
      <style>{`@page { size: A4 ${wide ? "landscape" : "portrait"}; margin: 12mm; }
        @media print { body { background: #fff !important; } .report-print { padding: 0; max-width: none; } }
        .report-print thead { display: table-header-group; }
        .report-print tfoot { display: table-row-group; }
        .report-print tr { break-inside: avoid; }`}</style>
      <PrintOnLoad enabled={flat.print === "1"} />
      <header className="mb-4 flex items-start justify-between gap-4 border-b-2 border-black pb-3">
        <div>
          <h1 className="text-[18px] font-extrabold">{definition.title}</h1>
          <p>{definition.snapshot ? "الوضع الحالي" : rangeLabel(range)}</p>
        </div>
        <div className="text-end">
          <p className="font-bold">{shop.shop_name}</p>
          <p>اتطبع {printedAt.format(new Date())}</p>
        </div>
      </header>
      {!table ? (
        <p className="font-bold">
          {reportMessage(result.ok ? "failed" : result.code)?.text}
        </p>
      ) : table.rows.length === 0 ? (
        <p>مفيش حاجة في الفترة دي.</p>
      ) : (
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {table.columns.map((column) => (
                <th
                  key={column.key}
                  className={`border border-black bg-neutral-100 px-1.5 py-1 font-bold ${isNumberColumn(column) ? "text-end" : "text-start"}`}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.cells.map((cells, rowIndex) => (
              <tr key={rowIndex}>
                {cells.map((cell, index) => (
                  <td
                    key={table.columns[index].key}
                    className={`border border-black px-1.5 py-1 ${isNumberColumn(table.columns[index]) ? "text-end whitespace-nowrap tabular-nums" : ""}`}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {table.totals.size > 0 && (
            <tfoot>
              <tr className="font-extrabold">
                {table.columns.map((column, index) => (
                  <td
                    key={column.key}
                    className={`border border-black bg-neutral-100 px-1.5 py-1 ${isNumberColumn(column) ? "text-end whitespace-nowrap tabular-nums" : ""}`}
                  >
                    {table.totals.has(column.key)
                      ? formatNumber(
                          column,
                          table.totals.get(column.key) as number,
                        )
                      : index === 0
                        ? TOTAL_LABEL
                        : ""}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      )}
      <div className="mx-auto max-w-xs">
        <PrintButton />
      </div>
    </main>
  );
}
