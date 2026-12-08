import { ClipboardList, PackageCheck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { productTitle } from "@/modules/inventory/queries";
import { closePurchaseOrder } from "@/modules/purchasing/actions";
import { Attachments } from "@/modules/purchasing/attachments";
import {
  invoiceStatus,
  orderStatus,
  purchasingMessage,
} from "@/modules/purchasing/labels";
import { requireData } from "@/modules/purchasing/queries";
import {
  formatDate,
  formatDateTime,
  requirePurchasing,
} from "@/modules/purchasing/session";

type OrderLine = {
  id: number;
  line_no: number;
  quantity: number;
  quantity_base: number;
  quantity_received_base: number;
  expected_price: number | null;
  products: { name: string; variant_label: string | null; sku: string };
  units: { name: string };
};

export default async function PurchaseOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase, user } = await requirePurchasing();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const order = requireData(
    await supabase
      .from("purchase_orders")
      .select(
        "id, number, status, note, created_at, closed_at, supplier_id, suppliers(name)",
      )
      .eq("id", id)
      .maybeSingle<{
        id: string;
        number: string;
        status: string;
        note: string | null;
        created_at: string;
        closed_at: string | null;
        supplier_id: string;
        suppliers: { name: string } | null;
      }>(),
    "purchase order",
  );
  if (!order) notFound();
  const [lines, invoices] = await Promise.all([
    supabase
      .from("purchase_order_lines")
      .select(
        "id, line_no, quantity, quantity_base, quantity_received_base, expected_price, products(name, variant_label, sku), units(name)",
      )
      .eq("order_id", id)
      .order("line_no")
      .returns<OrderLine[]>(),
    supabase
      .from("purchase_invoices")
      .select("id, number, invoice_date, total, status")
      .eq("order_id", id)
      .order("created_at")
      .returns<
        {
          id: string;
          number: string;
          invoice_date: string;
          total: number;
          status: string;
        }[]
      >(),
  ]);
  const rows = requireData(lines, "order lines");
  const message = purchasingMessage(query.status);

  return (
    <WorkspaceShell
      title={`أمر شراء ${order.number}`}
      description={`${order.suppliers?.name ?? ""} — ${formatDateTime(order.created_at)}`}
      icon={ClipboardList}
      user={user}
      back={{ href: "/workspace/purchasing/orders", label: "أوامر الشراء" }}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Badge
          tone={orderStatus[order.status]?.tone}
          className="px-3 py-1 text-sm"
        >
          {orderStatus[order.status]?.label}
        </Badge>
        {order.status === "open" && (
          <>
            <Link
              href={`/workspace/purchasing/invoices/new?order=${order.id}`}
              className={buttonClass("primary")}
            >
              <PackageCheck aria-hidden />
              استلام دفعة (فاتورة)
            </Link>
            <form action={closePurchaseOrder}>
              <input type="hidden" name="order_id" value={order.id} />
              <SubmitButton variant="secondary" pendingText="جاري القفل…">
                قفل الأمر (مش مستني الباقي)
              </SubmitButton>
            </form>
            <form action={closePurchaseOrder}>
              <input type="hidden" name="order_id" value={order.id} />
              <input type="hidden" name="cancel" value="true" />
              <SubmitButton variant="danger" pendingText="جاري الإلغاء…">
                إلغاء الأمر
              </SubmitButton>
            </form>
          </>
        )}
      </div>
      {order.note && <p className="mb-4 text-sm">{order.note}</p>}

      <div className="mb-6 overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
        <table className="w-full min-w-[36rem] text-sm">
          <thead className="bg-surface text-muted-foreground">
            <tr>
              <th className="p-3 text-start font-bold">الصنف</th>
              <th className="p-3 text-start font-bold">المطلوب</th>
              <th className="p-3 text-start font-bold">اتستلم</th>
              <th className="p-3 text-start font-bold">الباقي</th>
              <th className="p-3 text-start font-bold">السعر المتوقع</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((line) => {
              const factor = Number(line.quantity_base) / Number(line.quantity);
              const received = Number(line.quantity_received_base) / factor;
              return (
                <tr key={line.id} className="border-t border-border">
                  <td className="p-3 font-bold">
                    {productTitle(line.products)}
                  </td>
                  <td className="p-3">
                    {formatQuantity(line.quantity)} {line.units.name}
                  </td>
                  <td className="p-3">{formatQuantity(received)}</td>
                  <td className="p-3">
                    {formatQuantity(Number(line.quantity) - received)}
                  </td>
                  <td className="p-3">
                    {line.expected_price
                      ? formatMoney(line.expected_price)
                      : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="mb-6 rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h2 className="mb-3 text-lg font-bold">فواتير الاستلام</h2>
        <ul className="grid gap-2">
          {requireData(invoices, "invoices").map((invoice) => (
            <li key={invoice.id} className="flex flex-wrap items-center gap-3">
              <Link
                href={`/workspace/purchasing/invoices/${invoice.id}`}
                className="font-bold text-primary hover:underline"
                dir="ltr"
              >
                {invoice.number}
              </Link>
              <span>{formatDate(invoice.invoice_date)}</span>
              <span className="font-bold">{formatMoney(invoice.total)}</span>
              <Badge tone={invoiceStatus[invoice.status]?.tone}>
                {invoiceStatus[invoice.status]?.label}
              </Badge>
            </li>
          ))}
          {!invoices.data?.length && (
            <li className="text-muted-foreground">لسه مفيش استلام.</li>
          )}
        </ul>
      </section>
      <Attachments
        supabase={supabase}
        documentType="purchase_order"
        documentId={order.id}
      />
    </WorkspaceShell>
  );
}
