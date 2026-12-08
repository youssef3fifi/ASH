import { SubmitButton } from "@/components/submit-button";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { saveShopSettings, setApprovalCode } from "@/modules/sales/actions";
import { salesMessage } from "@/modules/sales/labels";
import { loadShopSettings } from "@/modules/sales/queries";
import { requireAnyPermission } from "@/modules/sales/session";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase, employee } = await requireAnyPermission("finance.manage");
  const message = salesMessage((await searchParams).status);
  const [shop, hasCode] = await Promise.all([
    loadShopSettings(supabase),
    supabase.rpc("has_price_approval_code"),
  ]);
  const isAdmin = employee.role === "admin";

  return (
    <WorkspaceShell title="إعدادات البيع">
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <form
          action={saveShopSettings}
          className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
        >
          <h2 className="text-lg font-bold">بيانات الإيصال</h2>
          <label className="grid gap-1">
            <span className="font-bold">اسم المحل</span>
            <Input
              name="shop_name"
              required
              maxLength={80}
              defaultValue={shop.shop_name}
            />
          </label>
          <label className="grid gap-1">
            <span className="font-bold">التليفون</span>
            <Input
              name="phone"
              dir="ltr"
              maxLength={40}
              defaultValue={shop.phone ?? ""}
              className="text-right"
            />
          </label>
          <label className="grid gap-1">
            <span className="font-bold">مقاس ورق الطابعة</span>
            <Select
              name="receipt_width"
              defaultValue={String(shop.receipt_width)}
            >
              <option value="80">٨٠ مم</option>
              <option value="58">٥٨ مم</option>
            </Select>
          </label>
          <label className="grid gap-1">
            <span className="font-bold">العنوان</span>
            <Input
              name="address"
              maxLength={200}
              defaultValue={shop.address ?? ""}
            />
          </label>
          <label className="grid gap-1">
            <span className="font-bold">سطر آخر الإيصال</span>
            <Input
              name="receipt_footer"
              maxLength={200}
              defaultValue={shop.receipt_footer ?? ""}
            />
          </label>
          {isAdmin ? (
            <SubmitButton>حفظ</SubmitButton>
          ) : (
            <p className="text-sm text-muted-foreground">
              المدير بس يقدر يغير البيانات دي.
            </p>
          )}
        </form>

        {isAdmin && (
          <form
            action={setApprovalCode}
            className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
          >
            <h2 className="text-lg font-bold">كود موافقة السعر</h2>
            <p className="text-sm text-muted-foreground">
              {hasCode.data
                ? "فيه كود متسجل. اكتب كود جديد لو عايز تغيره."
                : "لسه مفيش كود. الكاشير مش هيقدر يبيع تحت الحد إلا لو ليه صلاحية."}{" "}
              بتكتبه على شاشة الكاشير لما يبيع بسعر أقل من المسموح.
            </p>
            <label className="grid gap-1">
              <span className="font-bold">الكود (٤ لـ ٨ أرقام)</span>
              <Input
                name="code"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                dir="ltr"
                required
              />
            </label>
            <label className="grid gap-1">
              <span className="font-bold">اكتبه تاني</span>
              <Input
                name="confirm"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                dir="ltr"
                required
              />
            </label>
            <SubmitButton>حفظ الكود</SubmitButton>
          </form>
        )}
      </div>
    </WorkspaceShell>
  );
}
