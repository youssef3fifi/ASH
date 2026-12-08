import {
  ClipboardList,
  FilePlus2,
  ReceiptText,
  Scale,
  ShoppingCart,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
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
  const { supabase, user } = await requirePurchasing();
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
      title="المشتريات والموردين"
      description="فواتير الشراء واستلام البضاعة ومديونيات الموردين."
      icon={ShoppingCart}
      user={user}
      back={{ href: "/workspace", label: "العودة لمساحة العمل" }}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <nav aria-label="إجراءات المشتريات" className="mb-6 flex flex-wrap gap-3">
        <Link
          href="/workspace/purchasing/invoices/new"
          className={buttonClass("primary")}
        >
          <FilePlus2 aria-hidden />
          فاتورة شراء جديدة
        </Link>
        <Link
          href="/workspace/purchasing/suppliers"
          className={buttonClass("secondary")}
        >
          <Truck aria-hidden />
          الموردين
        </Link>
        <Link
          href="/workspace/purchasing/orders"
          className={buttonClass("secondary")}
        >
          <ClipboardList aria-hidden />
          أوامر الشراء
        </Link>
        <Link
          href="/workspace/purchasing/prices"
          className={buttonClass("secondary")}
        >
          <Scale aria-hidden />
          مقارنة أسعار الموردين
        </Link>
      </nav>

      <dl className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <dt className="text-sm text-muted-foreground">علينا للموردين</dt>
          <dd
            className={`text-2xl font-extrabold ${owed > 0 ? "text-destructive" : ""}`}
          >
            {formatMoney(owed)}
          </dd>
        </div>
        <Link
          href="/workspace/purchasing/orders"
          className="rounded-2xl border border-border bg-card p-4 shadow-sm hover:border-primary/40"
        >
          <dt className="text-sm text-muted-foreground">أوامر شراء مفتوحة</dt>
          <dd className="text-2xl font-extrabold">
            {(openOrders.count ?? 0).toLocaleString("ar-EG")}
          </dd>
        </Link>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <dt className="text-sm text-muted-foreground">مطالبات ضمان مفتوحة</dt>
          <dd className="text-2xl font-extrabold">
            {(openClaims.count ?? 0).toLocaleString("ar-EG")}
          </dd>
        </div>
      </dl>

      <form className="mb-4 flex flex-wrap items-center gap-3">
        <Select name="view" defaultValue={view} aria-label="العرض">
          <option value="all">كل الفواتير</option>
          <option value="unpaid">الآجل بس</option>
        </Select>
        <button className={buttonClass("secondary")}>عرض</button>
      </form>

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
