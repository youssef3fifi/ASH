import { ReceiptText, ScanBarcode, Search } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney } from "@/modules/inventory/labels";
import { normalizeDigits } from "@/modules/inventory/parse";
import {
  invoiceLabel,
  invoiceStatus,
  salesMessage,
} from "@/modules/sales/labels";
import { loadInvoices } from "@/modules/sales/queries";
import {
  formatDateTime,
  requireAnyPermission,
  salesReadCodes,
} from "@/modules/sales/session";

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const { supabase, permissions } = await requireAnyPermission(
    ...salesReadCodes,
  );
  const params = await searchParams;
  const typed = normalizeDigits(params.q ?? "").replace(/\D/g, "");
  const search = typed ? Number(typed) : null;
  const rows = await loadInvoices(supabase, { search, limit: 150 });
  const message = salesMessage(params.status);
  const showCashier = permissions.has("sales.read_others");

  return (
    <WorkspaceShell
      title="الفواتير"
      actions={
        permissions.has("sales.checkout") ? (
          <Link href="/workspace/pos" className={buttonClass("primary")}>
            <ScanBarcode aria-hidden />
            بيع جديد
          </Link>
        ) : undefined
      }
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <form role="search" className="mb-4 flex max-w-md gap-2">
        <label htmlFor="invoice-search" className="sr-only">
          رقم الفاتورة
        </label>
        <Input
          id="invoice-search"
          name="q"
          inputMode="numeric"
          defaultValue={params.q ?? ""}
          placeholder="رقم الفاتورة"
        />
        <button type="submit" className={buttonClass("secondary", "min-h-12")}>
          <Search aria-hidden />
          بحث
        </button>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
          {search ? "مفيش فاتورة بالرقم ده." : "مفيش فواتير لسه."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
          <table className="w-full min-w-[36rem] text-sm">
            <thead className="bg-surface text-muted-foreground">
              <tr>
                <th className="p-3 text-start font-bold">الفاتورة</th>
                <th className="p-3 text-start font-bold">الوقت</th>
                <th className="p-3 text-start font-bold">العميل</th>
                {showCashier && (
                  <th className="p-3 text-start font-bold">الكاشير</th>
                )}
                <th className="p-3 text-start font-bold">الإجمالي</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((invoice) => (
                <tr key={invoice.id} className="border-t border-border">
                  <td className="p-3">
                    <Link
                      href={`/workspace/sales/${invoice.id}`}
                      className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline"
                    >
                      <ReceiptText aria-hidden className="size-4" />
                      {invoiceLabel(invoice.number)}
                    </Link>
                    {invoice.status === "cancelled" && (
                      <Badge
                        tone={invoiceStatus.cancelled.tone}
                        className="ms-2"
                      >
                        {invoiceStatus.cancelled.label}
                      </Badge>
                    )}
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {formatDateTime(invoice.created_at)}
                  </td>
                  <td className="p-3">
                    {invoice.customer_name ?? "عميل نقدي"}
                  </td>
                  {showCashier && (
                    <td className="p-3">{invoice.cashier_name}</td>
                  )}
                  <td className="p-3 font-bold">
                    {formatMoney(invoice.total)}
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
