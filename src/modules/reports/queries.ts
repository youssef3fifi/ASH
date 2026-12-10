import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { databaseErrorCode, isUuid } from "@/modules/inventory/parse";
import type { FilterName, ReportDefinition, Row } from "./definitions";
import type { DateRange } from "./range";

export type ReportFilters = Partial<Record<FilterName, string>>;

/**
 * The filters a report accepts, read from the page address. Unknown names
 * are dropped; ids must be ids and fixed choices must be one of the options.
 */
export function readFilters(
  definition: ReportDefinition,
  params: Record<string, string | string[] | undefined>,
): ReportFilters {
  const filters: ReportFilters = {};
  for (const filter of definition.filters) {
    const raw = params[filter.name];
    const value = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? "";
    if (!value) continue;
    if (
      filter.name === "employee" ||
      filter.name === "technician" ||
      filter.name === "supplier" ||
      filter.name === "product"
    ) {
      if (isUuid(value)) filters[filter.name] = value;
    } else if (filter.options) {
      if (filter.options.some((option) => option.value === value))
        filters[filter.name] = value;
    } else {
      filters[filter.name] = value.slice(0, 100);
    }
  }
  return filters;
}

export function filterQuery(filters: ReportFilters) {
  return Object.entries(filters)
    .filter(([, value]) => value)
    .map(
      ([name, value]) =>
        `${encodeURIComponent(name)}=${encodeURIComponent(value as string)}`,
    )
    .join("&");
}

export type ReportResult =
  { ok: true; rows: Row[] } | { ok: false; code: string };

export async function loadReport(
  supabase: SupabaseClient,
  definition: ReportDefinition,
  range: Pick<DateRange, "from" | "to">,
  filters: ReportFilters,
): Promise<ReportResult> {
  if (definition.key === "supplier_statement" && !filters.supplier)
    return { ok: false, code: "supplier_required" };
  const { data, error } = await supabase.rpc("report", {
    report_key: definition.key,
    from_date: range.from,
    to_date: range.to,
    filters,
  });
  if (error) return { ok: false, code: databaseErrorCode(error) };
  return { ok: true, rows: Array.isArray(data) ? (data as Row[]) : [] };
}

export type FilterChoices = {
  employees: { id: string; name: string; role: string; active: boolean }[];
  suppliers: { id: string; name: string }[];
  products: { id: string; name: string }[];
};

export async function loadFilterChoices(
  supabase: SupabaseClient,
): Promise<FilterChoices> {
  const { data, error } = await supabase.rpc("report_filters");
  if (error || !data) return { employees: [], suppliers: [], products: [] };
  const value = data as Partial<FilterChoices>;
  return {
    employees: value.employees ?? [],
    suppliers: value.suppliers ?? [],
    products: value.products ?? [],
  };
}

export type Dashboard = {
  revenue: number;
  gross_profit: number | null;
  net_profit: number | null;
  expenses: number;
  accounts: Record<string, number>;
  balance: number;
  receivables: number;
  payables: number;
  supplier_credit: number;
  stock_value: number | null;
  low_stock: number;
  active_jobs: number;
  completed_jobs: number;
  ready: number;
  home_visits: number;
  open_visits: number;
  custody: number;
  parts_out: number;
  open_complaints: number;
  summary: {
    sales_count: number;
    sales_total: number;
    repair_count: number;
    repair_total: number;
    refunds: number;
    returns_count: number;
    new_jobs: number;
    delivered: number;
    debt_collected: number;
    expenses_count: number;
    money_in: number;
    money_out: number;
  };
};

export async function loadDashboard(
  supabase: SupabaseClient,
  range: Pick<DateRange, "from" | "to">,
): Promise<Dashboard> {
  const { data, error } = await supabase.rpc("dashboard", {
    from_date: range.from,
    to_date: range.to,
  });
  if (error || !data) throw new Error("Unable to load the dashboard");
  return data as Dashboard;
}
