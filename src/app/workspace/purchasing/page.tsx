import { FilePlus2, ReceiptText } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { StatTile } from "@/components/stat-tile";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney } from "@/modules/inventory/labels";
import { invoiceStatus, purchasingMessage } from "@/modules/purchasing/labels";
import { loadSuppliers, requireData } from "@/modules/purchasing/queries";
import { formatDate, requirePurchasing } from "@/modules/purchasing/session";

type InvoiceRow = {
  id: string;
  number: string;
  kind: string;
  supplier_id: string | null;
  supplier_label: string | null;
  supplier_invoice_number: string | null;
  invoice_date: string;
  total: number;
  status: string;
};

export default async function PurchasingPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; view?: string; supplier?: string }>;
}) {
  const { supabase } = await requirePurchasing();
  const params = await searchParams;
  const view = params.view === "unpaid" ? "unpaid" : "all";
  let query = supabase
    .from("purchase_invoices")
    .select(
      "id, number, kind, supplier_id, supplier_label, supplier_invoice_number, invoice_date, total, status",
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (view === "unpaid") query = query.eq("status", "unpaid");
  const [invoices, { suppliers, balances }, openOrders, openClaims] =
    await Promise.all([
      query.returns<InvoiceRow[]>(),
      loadSuppliers(supabase),
      supabase
        .from("purchase_orders")
        .select("id", { count: "exact", head: true })
        .eq("status", "open"),
      supabase
        .from("purchase_returns")
        .select("id", { count: "exact", head: true })
        .eq("status", "claim_open"),
    ]);
  const rows = requireData(invoices, "purchase invoices");
  const names = new Map(suppliers.map((s) => [s.id, s.name]));
  const owed = [...balances.values()].reduce(
    (sum, entry) => sum + Number(entry.payable),
    0,
  );
  const message = purchasingMessage(params.status);

  return (
    <WorkspaceShell
      title="فواتير الشراء"
      actions={
        <Link
          href="/workspace/purchasing/invoices/new"
          className={buttonClass("primary")}
        >
          <FilePlus2 aria-hidden />
          فاتورة شراء جديدة
        </Link>
      }
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatTile
          label="علينا للموردين"
          value={formatMoney(owed)}
          href="/workspace/purchasing/suppliers"
          tone={owed > 0 ? "danger" : "neutral"}
        />
        <StatTile
          label="أوامر شراء مفتوحة"
          value={(openOrders.count ?? 0).toLocaleString("ar-EG")}
          href="/workspace/purchasing/orders"
        />
        {(openClaims.count ?? 0) > 0 && (
          <StatTile
            label="مطالبات ضمان مفتوحة"
            value={(openClaims.count ?? 0).toLocaleString("ar-EG")}
          />
        )}
      </div>

      <nav aria-label="عرض" className="mb-4 flex flex-wrap gap-2">
        {[
          { value: "all", label: "كل الفواتير", href: "/workspace/purchasing" },
          {
            value: "unpaid",
            label: "الآجل بس",
            href: "/workspace/purchasing?view=unpaid",
          },
        ].map((entry) => (
          <Link
            key={entry.value}
            href={entry.href}
            aria-current={view === entry.value ? "page" : undefined}
            className={`inline-flex min-h-9 items-center rounded-full border px-3 text-sm font-bold ${
              view === entry.value
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {entry.label}
          </Link>
        ))}
      </nav>

      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="bg-surface text-muted-foreground">
            <tr>
              <th className="p-3 text-start font-bold">الفاتورة</th>
              <th className="p-3 text-start font-bold">المورد</th>
              <th className="p-3 text-start font-bold">التاريخ</th>
              <th className="p-3 text-start font-bold">الإجمالي</th>
              <th className="p-3 text-start font-bold">الحالة</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((invoice) => (
              <tr key={invoice.id} className="border-t border-border">
                <td className="p-3">
                  <Link
                    href={`/workspace/purchasing/invoices/${invoice.id}`}
                    className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline"
                  >
                    <ReceiptText aria-hidden className="size-4" />
                    <span dir="ltr">{invoice.number}</span>
                  </Link>
                  {invoice.kind === "opening" && (
                    <Badge className="ms-2">رصيد افتتاحي</Badge>
                  )}
                </td>
                <td className="p-3">
                  {invoice.supplier_id
                    ? names.get(invoice.supplier_id)
                    : (invoice.supplier_label ?? "بدون مورد")}
                </td>
                <td className="p-3">{formatDate(invoice.invoice_date)}</td>
                <td className="p-3 font-bold">{formatMoney(invoice.total)}</td>
                <td className="p-3">
                  <Badge tone={invoiceStatus[invoice.status]?.tone}>
                    {invoiceStatus[invoice.status]?.label}
                  </Badge>
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td
                  colSpan={5}
                  className="p-6 text-center text-muted-foreground"
                >
                  مفيش فواتير شراء لسه.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </WorkspaceShell>
  );
}
