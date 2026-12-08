import { ScanBarcode } from "lucide-react";
import Link from "next/link";
import { MoreDetails } from "@/components/more-details";
import { StatTile } from "@/components/stat-tile";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { closeShift } from "@/modules/sales/actions";
import { paymentMethods } from "@/modules/sales/cart";
import {
  paymentMethodLabels,
  salesMessage,
  shiftLabel,
} from "@/modules/sales/labels";
import { OpenShiftForm } from "@/modules/sales/open-shift-form";
import { loadOpenShift, shiftSummary } from "@/modules/sales/queries";
import { formatDateTime, requireAnyPermission } from "@/modules/sales/session";

export default async function ShiftPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase, employee } =
    await requireAnyPermission("shifts.manage_own");
  const params = await searchParams;
  const message = salesMessage(params.status);
  const shift = await loadOpenShift(supabase, employee.id);

  if (!shift) {
    return (
      <WorkspaceShell title="ورديتي" description="مفيش وردية مفتوحة.">
        {message && (
          <StatusMessage tone={message.tone} className="mb-6 max-w-md">
            {message.text}
          </StatusMessage>
        )}
        <OpenShiftForm />
      </WorkspaceShell>
    );
  }

  const summary = await shiftSummary(supabase, shift.id);
  return (
    <WorkspaceShell
      title={shiftLabel(shift.number)}
      description={`مفتوحة من ${formatDateTime(shift.opened_at)}`}
      actions={
        <Link href="/workspace/pos" className={buttonClass("primary")}>
          <ScanBarcode aria-hidden />
          بيع
        </Link>
      }
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="المبيعات" value={formatMoney(summary.total)} />
        <StatTile label="عدد الفواتير" value={formatQuantity(summary.count)} />
        {paymentMethods
          .filter((method) => summary.byMethod.get(method))
          .map((method) => (
            <StatTile
              key={method}
              label={paymentMethodLabels[method]}
              value={formatMoney(summary.byMethod.get(method) ?? 0)}
            />
          ))}
      </div>

      <form
        action={closeShift}
        className="max-w-md space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
      >
        <input type="hidden" name="key" value={crypto.randomUUID()} />
        <h2 className="text-lg font-bold">قفل الوردية</h2>
        <MoreDetails title="عد الدرج (اختياري)">
          <div className="grid gap-3">
            <label className="grid gap-1">
              <span className="font-bold">الفلوس اللي في الدرج</span>
              <Input
                name="closing_counted"
                inputMode="decimal"
                dir="ltr"
                autoComplete="off"
                className="text-right"
              />
            </label>
            <label className="grid gap-1">
              <span className="font-bold">ملاحظة</span>
              <Input name="note" maxLength={500} />
            </label>
          </div>
        </MoreDetails>
        <SubmitButton
          variant="danger"
          pendingText="جاري القفل…"
          className="min-h-12 w-full"
        >
          قفل الوردية
        </SubmitButton>
      </form>
    </WorkspaceShell>
  );
}
