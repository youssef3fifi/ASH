import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { invoiceLabel } from "@/modules/sales/labels";
import { employeeNames } from "@/modules/sales/queries";
import { formatDateTime, requireAnyPermission } from "@/modules/sales/session";

type Exception = {
  id: number;
  invoice_id: string;
  quantity: number;
  list_price: number | null;
  unit_price: number;
  final_amount: number;
  min_amount: number;
  employee_id: string;
  approved_by: string;
  approval: "permission" | "admin_code";
  occurred_at: string;
  sales_invoices: { number: number } | null;
  products: { name: string } | null;
};

export default async function ExceptionsPage() {
  const { supabase } = await requireAnyPermission("finance.manage");
  const result = await supabase
    .from("sales_price_exceptions")
    .select(
      "id, invoice_id, quantity, list_price, unit_price, final_amount, min_amount, employee_id, approved_by, approval, occurred_at, sales_invoices(number), products(name)",
    )
    .order("occurred_at", { ascending: false })
    .limit(150)
    .returns<Exception[]>();
  if (result.error) throw new Error("Unable to load price exceptions");
  const rows = result.data ?? [];
  const names = await employeeNames(
    supabase,
    rows.flatMap((row) => [row.employee_id, row.approved_by]),
  );

  return (
    <WorkspaceShell
      title="أسعار أقل من الحد"
      description="كل بيع تحت أقل سعر مسموح، ومين وافق عليه."
    >
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
          مفيش بيع تحت الحد.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
          <table className="w-full min-w-[44rem] text-sm">
            <thead className="bg-surface text-muted-foreground">
              <tr>
                <th className="p-3 text-start font-bold">الوقت</th>
                <th className="p-3 text-start font-bold">الصنف</th>
                <th className="p-3 text-start font-bold">السعر الأصلي</th>
                <th className="p-3 text-start font-bold">اتباع بـ</th>
                <th className="p-3 text-start font-bold">الحد</th>
                <th className="p-3 text-start font-bold">الموظف</th>
                <th className="p-3 text-start font-bold">الموافقة</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-border">
                  <td className="p-3 text-muted-foreground">
                    {formatDateTime(row.occurred_at)}
                    {row.sales_invoices && (
                      <Link
                        href={`/workspace/sales/${row.invoice_id}`}
                        className="block font-bold text-primary hover:underline"
                      >
                        {invoiceLabel(row.sales_invoices.number)}
                      </Link>
                    )}
                  </td>
                  <td className="p-3">
                    {row.products?.name} × {formatQuantity(row.quantity)}
                  </td>
                  <td className="p-3">
                    {row.list_price === null
                      ? "—"
                      : formatMoney(row.list_price)}
                  </td>
                  <td className="p-3 font-bold">
                    {formatMoney(row.final_amount)}
                  </td>
                  <td className="p-3">{formatMoney(row.min_amount)}</td>
                  <td className="p-3">{names.get(row.employee_id) ?? "—"}</td>
                  <td className="p-3">
                    <Badge
                      tone={row.approval === "admin_code" ? "accent" : "info"}
                    >
                      {row.approval === "admin_code" ? "كود المدير" : "صلاحية"}
                    </Badge>{" "}
                    {names.get(row.approved_by) ?? ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WorkspaceShell>
  );
}
