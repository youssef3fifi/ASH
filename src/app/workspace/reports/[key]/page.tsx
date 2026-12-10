import { FileSpreadsheet, Printer } from "lucide-react";
import Link from "next/link";
import { PageTabs } from "@/components/page-tabs";
import { buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatQuantity } from "@/modules/inventory/labels";
import { openReports, requireReport } from "@/modules/reports/access";
import {
  reportDefinition,
  type ReportFilter,
} from "@/modules/reports/definitions";
import { reportMessage } from "@/modules/reports/labels";
import {
  filterQuery,
  loadFilterChoices,
  loadReport,
  readFilters,
  type FilterChoices,
  type ReportFilters,
} from "@/modules/reports/queries";
import { RangePicker } from "@/modules/reports/range-picker";
import { rangeLabel, rangeQuery, resolveRange } from "@/modules/reports/range";
import { ReportTable, SCREEN_ROWS } from "@/modules/reports/report-table";
import { buildTable } from "@/modules/reports/table";

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function choicesFor(filter: ReportFilter, choices: FilterChoices) {
  switch (filter.name) {
    case "employee":
      return choices.employees.map((entry) => ({
        value: entry.id,
        label: entry.active ? entry.name : `${entry.name} (موقوف)`,
      }));
    case "technician":
      return choices.employees
        .filter((entry) => entry.role === "technician")
        .map((entry) => ({ value: entry.id, label: entry.name }));
    case "supplier":
      return choices.suppliers.map((entry) => ({
        value: entry.id,
        label: entry.name,
      }));
    case "product":
      return choices.products.map((entry) => ({
        value: entry.id,
        label: entry.name,
      }));
    default:
      return filter.options ?? null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ key: string }>;
}) {
  const { key } = await params;
  return { title: reportDefinition(key)?.title ?? "التقارير" };
}

export default async function ReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<Params>;
}) {
  const [{ key }, query] = await Promise.all([params, searchParams]);
  const { supabase, permissions, definition, access } =
    await requireReport(key);
  const range = resolveRange({
    range: first(query.range),
    from: first(query.from),
    to: first(query.to),
  });
  const filters: ReportFilters = readFilters(definition, query);
  const [result, choices] = await Promise.all([
    loadReport(supabase, definition, range, filters),
    definition.filters.some((filter) =>
      ["employee", "technician", "supplier", "product"].includes(filter.name),
    )
      ? loadFilterChoices(supabase)
      : Promise.resolve({ employees: [], suppliers: [], products: [] }),
  ]);
  const message = reportMessage(
    result.ok ? (range.invalid ? "bad_range" : undefined) : result.code,
  );
  const table = result.ok
    ? buildTable(definition, result.rows, access, { screen: true })
    : null;
  const keepFilters = filterQuery(filters);
  const exportQuery = [rangeQuery(range), keepFilters]
    .filter(Boolean)
    .join("&");
  const basePath = `/workspace/reports/${definition.key}`;
  const siblings = openReports(permissions).filter(
    (entry) => entry.group === definition.group,
  );

  return (
    <WorkspaceShell
      title={definition.title}
      description={
        definition.snapshot
          ? `${definition.description}`
          : `${definition.description} ${rangeLabel(range)}`
      }
      back={{ href: "/workspace/reports", label: "كل التقارير" }}
      actions={
        result.ok && (
          <>
            <a
              href={`${basePath}/xlsx?${exportQuery}`}
              className={buttonClass("secondary")}
              download
            >
              <FileSpreadsheet aria-hidden />
              Excel
            </a>
            <Link
              href={`/print/report/${definition.key}?${exportQuery}&print=1`}
              target="_blank"
              className={buttonClass("secondary")}
            >
              <Printer aria-hidden />
              طباعة / PDF
            </Link>
          </>
        )
      }
    >
      <PageTabs
        tabs={siblings.map((entry) => ({
          value: entry.key,
          label: entry.title,
        }))}
        active={definition.key}
        basePath="/workspace/reports"
        label="تقارير القسم"
        hrefFor={(value) => `/workspace/reports/${value}?${rangeQuery(range)}`}
      />
      {!definition.snapshot && (
        <RangePicker
          basePath={basePath}
          range={range}
          keep={keepFilters}
          hidden={filters as Record<string, string>}
        />
      )}
      {definition.filters.length > 0 && (
        <form
          method="get"
          action={basePath}
          className="mb-5 flex flex-wrap items-end gap-3 print:hidden"
        >
          {range.preset === "custom" ? (
            <>
              <input type="hidden" name="range" value="custom" />
              <input type="hidden" name="from" value={range.from} />
              <input type="hidden" name="to" value={range.to} />
            </>
          ) : (
            <input type="hidden" name="range" value={range.preset} />
          )}
          {definition.filters.map((filter) => {
            const list = choicesFor(filter, choices);
            return (
              <label
                key={filter.name}
                className="grid min-w-40 flex-1 gap-1 text-sm font-bold sm:flex-none"
              >
                {filter.label}
                {list ? (
                  <Select
                    name={filter.name}
                    defaultValue={filters[filter.name] ?? ""}
                  >
                    {!list.some((option) => option.value === "") && (
                      <option value="">الكل</option>
                    )}
                    {list.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Input
                    name={filter.name}
                    defaultValue={filters[filter.name] ?? ""}
                    maxLength={100}
                    className="min-h-11"
                  />
                )}
              </label>
            );
          })}
          <button className={buttonClass("primary")}>اعرض</button>
        </form>
      )}
      {message && (
        <StatusMessage tone={message.tone} className="mb-5 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      {table &&
        (table.rows.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-card p-6 text-center text-muted-foreground">
            مفيش حاجة في الفترة دي.
          </p>
        ) : (
          <>
            <ReportTable definition={definition} table={table} />
            <p className="mt-3 text-sm text-muted-foreground">
              {table.rows.length > SCREEN_ROWS
                ? `ظاهر أول ${formatQuantity(SCREEN_ROWS)} سطر من ${formatQuantity(table.rows.length)}. الإجمالي محسوب على كل الأسطر، وملف Excel فيه الكل.`
                : `${formatQuantity(table.rows.length)} سطر. ملف Excel فيه أعمدة زيادة.`}
            </p>
          </>
        ))}
    </WorkspaceShell>
  );
}
