import { StatTile } from "@/components/stat-tile";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney } from "@/modules/inventory/labels";
import { accountLabels, fundKindLabels } from "@/modules/sales/labels";
import { employeeNames } from "@/modules/sales/queries";
import { formatDateTime, requireAnyPermission } from "@/modules/sales/session";

type Movement = {
  id: number;
  occurred_at: string;
  account: string;
  kind: string;
  amount: number;
  actor_id: string | null;
  note: string | null;
};

const accountOrder = ["cash", "bank_transfer", "instapay", "wallet", "custody"];

export default async function FundsPage() {
  const { supabase } = await requireAnyPermission("finance.manage");
  const [balances, movements] = await Promise.all([
    supabase.rpc("fund_balances"),
    supabase
      .from("fund_movements")
      .select("id, occurred_at, account, kind, amount, actor_id, note")
      .order("id", { ascending: false })
      .limit(100)
      .returns<Movement[]>(),
  ]);
  if (balances.error || movements.error)
    throw new Error("Unable to load funds");
  const byAccount = new Map<string, number>(
    ((balances.data ?? []) as { account: string; balance: number }[]).map(
      (row) => [row.account, Number(row.balance)],
    ),
  );
  const total = [...byAccount.values()].reduce((sum, value) => sum + value, 0);
  const rows = movements.data ?? [];
  const names = await employeeNames(
    supabase,
    rows.map((row) => row.actor_id),
  );

  return (
    <WorkspaceShell title="الخزنة" description="الفلوس في كل حساب دلوقتي.">
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-6">
        {accountOrder.map((account) => {
          const value = byAccount.get(account) ?? 0;
          return (
            <StatTile
              key={account}
              label={accountLabels[account]}
              value={formatMoney(value)}
              tone={value < 0 ? "danger" : "neutral"}
            />
          );
        })}
        <StatTile label="الإجمالي" value={formatMoney(total)} />
      </div>
      <h2 className="mb-3 text-lg font-bold">آخر الحركات</h2>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
        <table className="w-full min-w-[36rem] text-sm">
          <thead className="bg-surface text-muted-foreground">
            <tr>
              <th className="p-3 text-start font-bold">الوقت</th>
              <th className="p-3 text-start font-bold">الحركة</th>
              <th className="p-3 text-start font-bold">الحساب</th>
              <th className="p-3 text-start font-bold">المبلغ</th>
              <th className="p-3 text-start font-bold">الموظف</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-border">
                <td className="p-3 text-muted-foreground">
                  {formatDateTime(row.occurred_at)}
                </td>
                <td className="p-3">
                  {fundKindLabels[row.kind] ?? row.kind}
                  {row.note && (
                    <span className="block text-xs text-muted-foreground">
                      {row.note}
                    </span>
                  )}
                </td>
                <td className="p-3">
                  {accountLabels[row.account] ?? row.account}
                </td>
                <td
                  dir="ltr"
                  className={`p-3 text-end font-bold ${Number(row.amount) < 0 ? "text-destructive" : "text-success"}`}
                >
                  {formatMoney(row.amount)}
                </td>
                <td className="p-3">
                  {(row.actor_id && names.get(row.actor_id)) ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </WorkspaceShell>
  );
}
