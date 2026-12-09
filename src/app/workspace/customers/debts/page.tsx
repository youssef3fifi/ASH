import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { StatTile } from "@/components/stat-tile";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { debtReadCodes } from "@/modules/maintenance/access";
import { loadCustomerDebts } from "@/modules/maintenance/queries";
import { requireAnyPermission } from "@/modules/sales/session";

export default async function DebtsPage() {
  const { supabase } = await requireAnyPermission(...debtReadCodes);
  const debts = await loadCustomerDebts(supabase);
  const total = debts.reduce((sum, row) => sum + Number(row.balance), 0);
  return (
    <WorkspaceShell
      title="فلوس على العملاء"
      description="من فواتير الصيانة. افتح العميل عشان تحصّل."
    >
      <div className="mb-6 grid max-w-md grid-cols-2 gap-3">
        <StatTile
          label="الإجمالي"
          value={formatMoney(total)}
          tone={total > 0 ? "danger" : "neutral"}
        />
        <StatTile label="عملاء" value={formatQuantity(debts.length)} />
      </div>
      {debts.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
          مفيش فلوس على حد.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card shadow-sm">
          {debts.map((row) => (
            <li key={row.customer_id}>
              <Link
                href={`/workspace/customers/${row.customer_id}`}
                className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 hover:bg-surface"
              >
                <span className="min-w-0">
                  <span className="block truncate font-bold">{row.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {formatQuantity(row.invoices)} فاتورة · {row.phone}
                  </span>
                </span>
                <span className="flex items-center gap-2 font-bold text-destructive">
                  {formatMoney(row.balance)}
                  <ChevronLeft aria-hidden className="size-5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </WorkspaceShell>
  );
}
