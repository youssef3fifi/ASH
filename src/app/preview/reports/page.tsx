import { BarChart3 } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { DashboardView } from "@/modules/reports/admin-dashboard";
import { reportDefinition, reportKeys } from "@/modules/reports/definitions";
import type { Dashboard } from "@/modules/reports/queries";
import { resolveRange } from "@/modules/reports/range";
import { ReportTable } from "@/modules/reports/report-table";
import { buildTable } from "@/modules/reports/table";

// Dev-only: the dashboard and a report table with made-up figures, to check
// the layout on a phone without signing in. The preview layout returns 404
// outside development; nothing here reaches the database.

const sample: Dashboard = {
  revenue: 18_450,
  gross_profit: 6_120.5,
  net_profit: 4_870.25,
  expenses: 950,
  accounts: {
    cash: 7_300,
    bank_transfer: 2_000,
    instapay: 1_150,
    wallet: 400,
    custody: 600,
  },
  balance: 11_450,
  receivables: 1_320,
  payables: 8_900,
  supplier_credit: 0,
  stock_value: 152_300,
  low_stock: 4,
  active_jobs: 9,
  completed_jobs: 3,
  ready: 2,
  home_visits: 5,
  open_visits: 3,
  custody: 600,
  parts_out: 6,
  open_complaints: 1,
  summary: {
    sales_count: 41,
    sales_total: 16_200,
    repair_count: 6,
    repair_total: 2_450,
    refunds: 200,
    returns_count: 1,
    new_jobs: 7,
    delivered: 4,
    debt_collected: 300,
    expenses_count: 3,
    money_in: 18_900,
    money_out: 2_150,
  },
};

const rows = Array.from({ length: 6 }, (_, index) => ({
  id: `00000000-0000-4000-8000-00000000000${index}`,
  number: 120 + index,
  created_at: `2027-01-15T${String(index + 6).padStart(2, "0")}:15:00Z`,
  cashier_name: index % 2 ? "منى" : "أحمد",
  status: "final",
  discount: 0,
  total: 250 + index * 37.5,
  cost: 150 + index * 20,
  profit: 100 + index * 17.5,
}));

export default async function ReportsPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
}) {
  const range = resolveRange(await searchParams);
  const permissions = new Set(reportKeys.map((key) => `reports.${key}`));
  const sales = reportDefinition("sales")!;
  return (
    <WorkspaceShell
      title="لوحة المدير (معاينة)"
      description="أرقام تجريبية للتطوير بس."
      icon={BarChart3}
      standalone
    >
      <DashboardView
        data={sample}
        permissions={permissions}
        range={range}
        basePath="/preview/reports"
      />
      <h2 className="mb-3 text-lg font-bold">{sales.title}</h2>
      <ReportTable
        definition={sales}
        table={buildTable(
          sales,
          rows,
          { costs: true, profits: true },
          { screen: true },
        )}
      />
    </WorkspaceShell>
  );
}
