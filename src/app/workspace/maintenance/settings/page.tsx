import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { saveFees } from "@/modules/maintenance/actions";
import { maintenanceMessage } from "@/modules/maintenance/labels";
import { saveRepairWarrantyDefault } from "@/modules/money/actions";
import { moneyMessage } from "@/modules/money/labels";
import { loadFees } from "@/modules/maintenance/queries";
import { requireAnyPermission } from "@/modules/sales/session";

export default async function MaintenanceSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase } = await requireAnyPermission("finance.manage");
  const fees = await loadFees(supabase);
  const status = (await searchParams).status;
  const message = maintenanceMessage(status) ?? moneyMessage(status);
  return (
    <WorkspaceShell
      title="إعدادات الصيانة"
      description="رسوم الكشف بتتكتب لوحدها في كل طلب جديد، وتقدر تغيرها في الطلب نفسه."
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <form
        action={saveFees}
        className="max-w-md space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
      >
        <label className="grid gap-1">
          <span className="font-bold">كشف في الورشة (جنيه)</span>
          <Input
            name="workshop_fee"
            inputMode="decimal"
            required
            defaultValue={String(Number(fees.workshop_inspection_fee))}
          />
        </label>
        <label className="grid gap-1">
          <span className="font-bold">كشف في البيت (جنيه)</span>
          <Input
            name="home_fee"
            inputMode="decimal"
            required
            defaultValue={String(Number(fees.home_inspection_fee))}
          />
        </label>
        <SubmitButton className="w-full">حفظ</SubmitButton>
      </form>
      <form
        action={saveRepairWarrantyDefault}
        className="mt-6 max-w-md space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
      >
        <label className="grid gap-1">
          <span className="font-bold">ضمان الصيانة (يوم)</span>
          <Input
            name="warranty_days"
            inputMode="numeric"
            required
            defaultValue={String(fees.repair_warranty_days)}
          />
          <span className="text-sm text-muted-foreground">
            بيتطبع على فاتورة الصيانة. تقدر تغيره في الطلب نفسه.
          </span>
        </label>
        <SubmitButton className="w-full">حفظ</SubmitButton>
      </form>
    </WorkspaceShell>
  );
}
