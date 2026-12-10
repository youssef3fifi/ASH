import { SubmitButton } from "@/components/submit-button";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney } from "@/modules/inventory/labels";
import { recordOwnerTransaction } from "@/modules/money/actions";
import { moneyMessage } from "@/modules/money/labels";
import { loadOwnerTransactions } from "@/modules/money/queries";
import { paymentMethods } from "@/modules/sales/cart";
import { accountLabels, paymentMethodLabels } from "@/modules/sales/labels";
import { employeeNames } from "@/modules/sales/queries";
import { formatDateTime, requireAnyPermission } from "@/modules/sales/session";

/** Money the owner puts into the shop or takes out. Not revenue and not an expense. */
export default async function OwnerMoneyPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase } = await requireAnyPermission("finance.manage");
  const rows = await loadOwnerTransactions(supabase);
  const names = await employeeNames(
    supabase,
    rows.map((row) => row.created_by),
  );
  const message = moneyMessage((await searchParams).status);
  const deposits = rows
    .filter((row) => row.kind === "deposit")
    .reduce((sum, row) => sum + Number(row.amount), 0);
  const withdrawals = rows
    .filter((row) => row.kind === "withdrawal")
    .reduce((sum, row) => sum + Number(row.amount), 0);

  return (
    <WorkspaceShell
      title="فلوس صاحب المحل"
      description="فلوس دخلها صاحب المحل أو سحبها. مش بتتحسب بيع ولا مصروف."
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <form
        action={recordOwnerTransaction}
        className="mb-8 max-w-md space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
      >
        <input type="hidden" name="key" value={crypto.randomUUID()} />
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="mb-1 font-bold">نوع الحركة</legend>
          <label className="flex min-h-12 items-center gap-2 rounded-lg border border-border px-3 has-checked:border-primary has-checked:bg-primary-soft">
            <input type="radio" name="kind" value="withdrawal" defaultChecked />
            سحب
          </label>
          <label className="flex min-h-12 items-center gap-2 rounded-lg border border-border px-3 has-checked:border-primary has-checked:bg-primary-soft">
            <input type="radio" name="kind" value="deposit" />
            إيداع
          </label>
        </fieldset>
        <label className="grid gap-1">
          <span className="font-bold">المبلغ (جنيه)</span>
          <Input name="amount" inputMode="decimal" required />
        </label>
        <label className="grid gap-1">
          <span className="font-bold">من / إلى</span>
          <Select name="method" defaultValue="cash">
            {paymentMethods
              .filter((method) => method !== "card")
              .map((method) => (
                <option key={method} value={method}>
                  {method === "cash"
                    ? accountLabels.cash
                    : paymentMethodLabels[method]}
                </option>
              ))}
          </Select>
        </label>
        <label className="grid gap-1">
          <span className="font-bold">ملاحظة (اختياري)</span>
          <Input name="note" maxLength={500} />
        </label>
        <SubmitButton className="w-full">سجّل</SubmitButton>
      </form>
      {rows.length > 0 && (
        <section className="max-w-3xl">
          <h2 className="mb-1 text-lg font-bold">آخر الحركات</h2>
          <p className="mb-3 text-sm text-muted-foreground">
            {`إيداع ${formatMoney(deposits)} · سحب ${formatMoney(withdrawals)}`}
          </p>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card shadow-sm">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <span>
                  <span className="font-bold">
                    {row.kind === "deposit" ? "إيداع" : "سحب"}
                    {` · ${accountLabels[row.account] ?? row.account}`}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {`${formatDateTime(row.created_at)} · ${names.get(row.created_by) ?? ""}`}
                    {row.note ? ` · ${row.note}` : ""}
                  </span>
                </span>
                <span
                  className={`font-bold ${row.kind === "deposit" ? "text-success" : "text-destructive"}`}
                >
                  {formatMoney(row.amount)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </WorkspaceShell>
  );
}
