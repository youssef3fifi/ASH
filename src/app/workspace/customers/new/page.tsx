import { MoreDetails } from "@/components/more-details";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { createCustomer } from "@/modules/maintenance/actions";
import { maintenanceMessage } from "@/modules/maintenance/labels";
import { requireAnyPermission } from "@/modules/sales/session";

export default async function NewCustomerPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAnyPermission(
    "customers.manage",
    "sales.checkout",
    "repairs.intake",
  );
  const message = maintenanceMessage((await searchParams).status);
  return (
    <WorkspaceShell
      title="عميل جديد"
      back={{ href: "/workspace/customers", label: "العملاء" }}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <form
        action={createCustomer}
        className="max-w-md space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
      >
        <input type="hidden" name="back" value="/workspace/customers/new" />
        <label className="grid gap-1">
          <span className="font-bold">الاسم</span>
          <Input name="name" required maxLength={120} />
        </label>
        <label className="grid gap-1">
          <span className="font-bold">رقم الموبايل</span>
          <Input name="phone" required inputMode="tel" dir="ltr" />
        </label>
        <MoreDetails>
          <div className="space-y-3">
            <label className="grid gap-1">
              <span className="font-bold">العنوان</span>
              <Input name="address" maxLength={300} />
            </label>
            <label className="grid gap-1">
              <span className="font-bold">اسم العنوان (البيت، الشغل…)</span>
              <Input name="address_label" maxLength={40} />
            </label>
            <label className="grid gap-1">
              <span className="font-bold">ملاحظات</span>
              <Input name="notes" maxLength={500} />
            </label>
          </div>
        </MoreDetails>
        <SubmitButton className="w-full">حفظ</SubmitButton>
      </form>
    </WorkspaceShell>
  );
}
