import { Receipt } from "lucide-react";
import { MoreDetails } from "@/components/more-details";
import { SubmitButton } from "@/components/submit-button";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { cairoBusinessDate } from "@/lib/business-date";
import { formatMoney } from "@/modules/inventory/labels";
import { recordExpense } from "@/modules/money/actions";
import { moneyMessage } from "@/modules/money/labels";
import { loadExpenses, loadStaffNames } from "@/modules/money/queries";
import { paymentMethods } from "@/modules/sales/cart";
import { paymentMethodLabels } from "@/modules/sales/labels";
import { requireAnyPermission } from "@/modules/sales/session";

const dateFormat = new Intl.DateTimeFormat("ar-EG", {
  timeZone: "UTC",
  dateStyle: "medium",
});

/** One expense: how much, on what. The drawer pays unless another method is chosen. */
export default async function ExpensePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase, employee } = await requireAnyPermission(
    "finance.record_expense",
    "finance.manage",
  );
  const [expenses, staff] = await Promise.all([
    loadExpenses(supabase),
    loadStaffNames(supabase),
  ]);
  const names = new Map(
    staff.map((person) => [person.id, person.display_name]),
  );
  const message = moneyMessage((await searchParams).status);
  const today = cairoBusinessDate(new Date());

  return (
    <WorkspaceShell
      title="مصروف جديد"
      description="الكاش بيطلع من درج الكاشير."
      icon={Receipt}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <form
        action={recordExpense}
        className="mb-8 max-w-md space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
      >
        <input type="hidden" name="key" value={crypto.randomUUID()} />
        <label className="grid gap-1">
          <span className="font-bold">المبلغ (جنيه)</span>
          <Input name="amount" inputMode="decimal" required />
        </label>
        <label className="grid gap-1">
          <span className="font-bold">على إيه؟</span>
          <Input
            name="description"
            required
            maxLength={300}
            placeholder="مثلاً: نظافة المحل"
          />
        </label>
        <MoreDetails>
          <div className="space-y-4">
            <label className="grid gap-1">
              <span className="font-bold">اتدفع إزاي</span>
              <Select name="method" defaultValue="cash">
                {paymentMethods.map((method) => (
                  <option key={method} value={method}>
                    {paymentMethodLabels[method]}
                  </option>
                ))}
              </Select>
            </label>
            <label className="grid gap-1">
              <span className="font-bold">التاريخ</span>
              <Input
                type="date"
                name="expense_date"
                defaultValue={today}
                max={today}
              />
            </label>
            <label className="grid gap-1">
              <span className="font-bold">الموظف المسؤول</span>
              <Select name="employee_id" defaultValue={employee.id}>
                {staff
                  .filter((person) => person.active)
                  .map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.display_name}
                    </option>
                  ))}
              </Select>
            </label>
          </div>
        </MoreDetails>
        <SubmitButton className="w-full">سجّل المصروف</SubmitButton>
      </form>
      {expenses.length > 0 && (
        <section className="max-w-3xl">
          <h2 className="mb-3 text-lg font-bold">آخر المصروفات</h2>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card shadow-sm">
            {expenses.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <span>
                  <span className="font-bold">{entry.description}</span>
                  <span className="block text-sm text-muted-foreground">
                    {`${dateFormat.format(new Date(`${entry.expense_date}T00:00:00Z`))} · ${names.get(entry.employee_id) ?? ""} · ${paymentMethodLabels[entry.method as keyof typeof paymentMethodLabels] ?? entry.method}`}
                  </span>
                </span>
                <span className="font-bold text-destructive">
                  {formatMoney(entry.amount)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </WorkspaceShell>
  );
}
