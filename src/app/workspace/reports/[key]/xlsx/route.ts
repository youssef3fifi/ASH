import { employeeSession } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import { writeXlsx } from "@/modules/inventory/xlsx";
import {
  accessFrom,
  canOpenReport,
  reportDefinition,
} from "@/modules/reports/definitions";
import { exportFileName, reportSheet } from "@/modules/reports/export";
import { loadReport, readFilters } from "@/modules/reports/queries";
import { resolveRange } from "@/modules/reports/range";

/**
 * The report as an .xlsx file. It runs the same database report as the page,
 * so the totals match; cost and profit columns are left out without the
 * permission (and the database blanks them anyway).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ key: string }> },
) {
  const { key } = await params;
  const definition = reportDefinition(key);
  if (!definition) return new Response("Not found", { status: 404 });
  const { supabase, employee } = await employeeSession();
  if (!supabase || !employee)
    return new Response("Unauthorized", { status: 401 });
  const permissions = await grantedPermissions(supabase, employee);
  if (!canOpenReport(definition, permissions))
    return new Response("Forbidden", { status: 403 });

  const search = new URL(request.url).searchParams;
  const query = Object.fromEntries(search.entries());
  const range = resolveRange(query);
  if (range.invalid) return new Response("Bad range", { status: 400 });
  const result = await loadReport(
    supabase,
    definition,
    range,
    readFilters(definition, query),
  );
  if (!result.ok)
    return new Response(result.code, {
      status: result.code === "forbidden" ? 403 : 400,
    });

  const file = writeXlsx(
    reportSheet(definition, result.rows, accessFrom(permissions), range),
  );
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${exportFileName(definition, range)}"`,
      "Cache-Control": "no-store",
    },
  });
}
