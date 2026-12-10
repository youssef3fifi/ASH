import { HandCoins } from "lucide-react";
import { MoreDetails } from "@/components/more-details";
import { StatTile } from "@/components/stat-tile";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { roleLabels, type EmployeeRole } from "@/lib/employee-session";
import { formatMoney } from "@/modules/inventory/labels";
import { payCommission, savePlan } from "@/modules/money/actions";
import { moneyMessage, payTypeLabels } from "@/modules/money/labels";
import { payTypes } from "@/modules/money/payload";
import { paymentMethods } from "@/modules/sales/cart";
import { paymentMethodLabels } from "@/modules/sales/labels";
import { requireAnyPermission } from "@/modules/sales/session";

type Summary = {
  employee_id: string;
  display_name: string;
  role: EmployeeRole;
  active: boolean;
  pay_type: string | null;
  commission_percent: number | null;
  salary: number | null;
  earned: number;
  paid: number;
  owed: number;
};

const percentFormat = new Intl.NumberFormat("ar-EG", {
  maximumFractionDigits: 2,
});

/** «العمولة»: each employee's pay plan, what they earned, and paying it out. */
export default async function CommissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase } = await requireAnyPermission("commissions.manage");
  const { data, error } = await supabase.rpc("commission_summary");
  if (error) throw new Error("Unable to load commissions");
  const rows = ((data ?? []) as Summary[]).filter(
    (row) => row.active || Number(row.owed) > 0,
  );
  const owed = rows.reduce((sum, row) => sum + Number(row.owed), 0);
  const message = moneyMessage((await searchParams).status);
  const back = "/workspace/employees/commissions";

  return (
    <WorkspaceShell
      title="العمولة"
      description="الفني بياخد نسبته من المصنعية والكشف، والكاشير من فواتير البيع. العمولة بتتحسب لما الفاتورة تتدفع كلها."
      icon={HandCoins}
      back={{ href: "/workspace/employees", label: "الموظفين" }}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <div className="mb-6 grid max-w-md grid-cols-2 gap-3">
        <StatTile
          label="عمولات لسه متصرفتش"
          value={formatMoney(owed)}
          tone={owed > 0 ? "danger" : "neutral"}
        />
      </div>
      <ul className="grid max-w-4xl gap-4 md:grid-cols-2">
        {rows.map((row) => (
          <li
            key={row.employee_id}
            className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-lg font-bold">{row.display_name}</span>
              <Badge>{roleLabels[row.role] ?? row.role}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {row.pay_type
                ? `${payTypeLabels[row.pay_type]}${
                    row.pay_type !== "salary"
                      ? ` · ${percentFormat.format(Number(row.commission_percent))}٪`
                      : ""
                  }${row.salary !== null ? ` · مرتب ${formatMoney(row.salary)}` : ""}`
                : "لسه متحددش نظام المرتب"}
            </p>
            <dl className="grid grid-cols-3 gap-2 text-center text-sm">
              <div className="rounded-lg bg-surface p-2">
                <dt className="text-muted-foreground">اتكسب</dt>
                <dd className="font-bold">{formatMoney(row.earned)}</dd>
              </div>
              <div className="rounded-lg bg-surface p-2">
                <dt className="text-muted-foreground">اتصرف</dt>
                <dd className="font-bold">{formatMoney(row.paid)}</dd>
              </div>
              <div className="rounded-lg bg-surface p-2">
                <dt className="text-muted-foreground">ليه</dt>
                <dd
                  className={`font-bold ${Number(row.owed) > 0 ? "text-destructive" : ""}`}
                >
                  {formatMoney(row.owed)}
                </dd>
              </div>
            </dl>
            {Number(row.owed) > 0 && (
              <MoreDetails title="صرف عمولة">
                <form action={payCommission} className="space-y-3">
                  <input
                    type="hidden"
                    name="employee_id"
                    value={row.employee_id}
                  />
                  <input type="hidden" name="back" value={back} />
                  <input type="hidden" name="key" value={crypto.randomUUID()} />
                  <label className="grid gap-1">
                    <span className="font-bold">المبلغ (جنيه)</span>
                    <Input
                      name="amount"
                      inputMode="decimal"
                      required
                      defaultValue={String(Number(row.owed))}
                    />
                  </label>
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
                  <SubmitButton className="w-full" pendingText="جاري الصرف…">
                    صرف
                  </SubmitButton>
                </form>
              </MoreDetails>
            )}
            <MoreDetails title="نظام المرتب">
              <form action={savePlan} className="space-y-3">
                <input
                  type="hidden"
                  name="employee_id"
                  value={row.employee_id}
                />
                <input type="hidden" name="back" value={back} />
                <label className="grid gap-1">
                  <span className="font-bold">بياخد إيه</span>
                  <Select
                    name="pay_type"
                    defaultValue={row.pay_type ?? "salary_commission"}
                  >
                    {payTypes.map((type) => (
                      <option key={type} value={type}>
                        {payTypeLabels[type]}
                      </option>
                    ))}
                  </Select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1">
                    <span className="font-bold">نسبة العمولة ٪</span>
                    <Input
                      name="commission_percent"
                      inputMode="decimal"
                      defaultValue={
                        row.commission_percent === null
                          ? ""
                          : String(Number(row.commission_percent))
                      }
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className="font-bold">المرتب (جنيه)</span>
                    <Input
                      name="salary"
                      inputMode="decimal"
                      defaultValue={
                        row.salary === null ? "" : String(Number(row.salary))
                      }
                    />
                  </label>
                </div>
                <p className="text-sm text-muted-foreground">
                  النسبة الجديدة بتتطبق على الفواتير اللي تتدفع من دلوقتي.
                </p>
                <SubmitButton className="w-full">حفظ</SubmitButton>
              </form>
            </MoreDetails>
          </li>
        ))}
      </ul>
    </WorkspaceShell>
  );
}
