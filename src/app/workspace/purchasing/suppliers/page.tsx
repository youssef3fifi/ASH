import { Save, Truck } from "lucide-react";
import Link from "next/link";
import { LiveSearch } from "@/components/live-search";
import { MoreDetails } from "@/components/more-details";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { fuzzyFilter } from "@/lib/search";
import { formatMoney } from "@/modules/inventory/labels";
import { saveSupplier } from "@/modules/purchasing/actions";
import { purchasingMessage } from "@/modules/purchasing/labels";
import { loadSuppliers } from "@/modules/purchasing/queries";
import { requirePurchasing } from "@/modules/purchasing/session";

export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const { supabase } = await requirePurchasing();
  const params = await searchParams;
  const { suppliers, balances } = await loadSuppliers(supabase);
  const rows = fuzzyFilter(suppliers, params.q ?? "", (s) =>
    [s.name, s.company, s.phone].filter(Boolean).join(" "),
  );
  const suggestions = suppliers.flatMap((s) =>
    s.company ? [s.name, s.company] : [s.name],
  );
  const message = purchasingMessage(params.status);

  return (
    <WorkspaceShell title="الموردين" icon={Truck}>
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="grid gap-3">
          <LiveSearch
            initial={params.q ?? ""}
            options={suggestions}
            placeholder="ابحث بالاسم أو الشركة أو الموبايل"
            label="بحث عن مورد"
            className="mb-0 max-w-none"
          />
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="bg-surface text-muted-foreground">
                <tr>
                  <th className="p-3 text-start font-bold">المورد</th>
                  <th className="p-3 text-start font-bold">الموبايل</th>
                  <th className="p-3 text-start font-bold">علينا</th>
                  <th className="p-3 text-start font-bold">رصيدنا عنده</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((supplier) => {
                  const balance = balances.get(supplier.id);
                  return (
                    <tr key={supplier.id} className="border-t border-border">
                      <td className="p-3">
                        <Link
                          href={`/workspace/purchasing/suppliers/${supplier.id}`}
                          className="font-bold text-primary hover:underline"
                        >
                          {supplier.name}
                        </Link>
                        {supplier.company && (
                          <span className="block text-xs text-muted-foreground">
                            {supplier.company}
                          </span>
                        )}
                        {!supplier.active && (
                          <Badge tone="danger" className="ms-2">
                            موقوف
                          </Badge>
                        )}
                      </td>
                      <td className="p-3" dir="ltr">
                        {supplier.phone ?? "—"}
                      </td>
                      <td
                        className={`p-3 font-bold ${Number(balance?.payable) > 0 ? "text-destructive" : ""}`}
                      >
                        {formatMoney(balance?.payable)}
                      </td>
                      <td className="p-3">{formatMoney(balance?.credit)}</td>
                    </tr>
                  );
                })}
                {!rows.length && (
                  <tr>
                    <td
                      colSpan={4}
                      className="p-6 text-center text-muted-foreground"
                    >
                      مفيش موردين.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <form
          action={saveSupplier}
          className="grid gap-3 rounded-2xl border border-border bg-card p-5 shadow-sm"
        >
          <h2 className="text-lg font-bold">مورد جديد</h2>
          <label className="grid gap-1.5">
            <span className="text-sm font-bold">الاسم</span>
            <Input name="name" required maxLength={120} />
          </label>
          <label className="grid gap-1.5">
            <span className="text-sm font-bold">الموبايل</span>
            <Input name="phone" inputMode="tel" dir="ltr" />
            <span className="text-xs text-muted-foreground">
              لازم لو هتشتري منه آجل.
            </span>
          </label>
          <MoreDetails>
            <div className="grid gap-3">
              <label className="grid gap-1.5">
                <span className="text-sm font-bold">الشركة</span>
                <Input name="company" maxLength={120} />
              </label>
              <label className="grid gap-1.5">
                <span className="text-sm font-bold">العنوان</span>
                <Input name="address" maxLength={300} />
              </label>
              <label className="grid gap-1.5">
                <span className="text-sm font-bold">ملاحظات</span>
                <textarea
                  name="notes"
                  maxLength={1000}
                  rows={2}
                  className="rounded-lg border border-input bg-background p-2"
                />
              </label>
            </div>
          </MoreDetails>
          <SubmitButton className="justify-self-start">
            <Save aria-hidden />
            حفظ المورد
          </SubmitButton>
        </form>
      </div>
    </WorkspaceShell>
  );
}
