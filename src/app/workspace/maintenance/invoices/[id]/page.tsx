import { Printer } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { isUuid } from "@/modules/inventory/parse";
import { collectDebt } from "@/modules/maintenance/actions";
import {
  jobLabel,
  maintenanceMessage,
  paymentKindLabels,
} from "@/modules/maintenance/labels";
import { PaymentFields } from "@/modules/maintenance/payment-fields";
import { loadRepairInvoice } from "@/modules/maintenance/queries";
import {
  accountLabels,
  invoiceLabel,
  paymentMethodLabels,
} from "@/modules/sales/labels";
import { formatDateTime, requireAnyPermission } from "@/modules/sales/session";

export default async function RepairInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase, permissions } = await requireAnyPermission(
    "repairs.read_all",
    "repairs.bill",
    "finance.manage",
  );
  const loaded = await loadRepairInvoice(supabase, id);
  if (!loaded) notFound();
  const { invoice, lines, balance, payments, job } = loaded;
  const message = maintenanceMessage((await searchParams).status);
  const owed = Number(balance.balance);
  return (
    <WorkspaceShell
      title={invoiceLabel(invoice.number)}
      description={`${formatDateTime(invoice.created_at)} · ${invoice.cashier_name}`}
      back={{
        href: `/workspace/maintenance/jobs/${invoice.job_id}?tab=money`,
        label: job ? jobLabel(job.number) : "الطلب",
      }}
      actions={
        <Link
          href={`/receipt/repair/${invoice.id}?print=1`}
          target="_blank"
          className={buttonClass("secondary")}
        >
          <Printer aria-hidden />
          طباعة
        </Link>
      }
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={owed > 0 ? "danger" : "success"}>
              {owed > 0 ? `باقي ${formatMoney(owed)}` : "مدفوعة"}
            </Badge>
            <span className="text-sm">
              {invoice.customer_name} · {invoice.customer_phone}
            </span>
          </div>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card shadow-sm">
            {lines.map((line) => (
              <li
                key={line.id}
                className="flex items-start justify-between gap-3 p-3"
              >
                <div className="min-w-0">
                  <p className="font-bold">{line.description}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatQuantity(line.quantity)} {line.unit_name ?? ""} ×{" "}
                    {formatMoney(line.unit_price)}
                  </p>
                </div>
                <span className="shrink-0 font-bold">
                  {formatMoney(line.amount)}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <aside className="space-y-3">
          <dl className="space-y-1 rounded-2xl border border-border bg-card p-4 text-sm shadow-sm">
            {Number(invoice.products_total) > 0 && (
              <div className="flex justify-between">
                <dt>الأصناف</dt>
                <dd>{formatMoney(invoice.products_total)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt>الصيانة</dt>
              <dd>{formatMoney(invoice.repair_gross)}</dd>
            </div>
            {Number(invoice.discount) > 0 && (
              <div className="flex justify-between">
                <dt>الخصم</dt>
                <dd>- {formatMoney(invoice.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between text-lg font-extrabold">
              <dt>الإجمالي</dt>
              <dd className="text-primary">{formatMoney(invoice.total)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>ضمان الصيانة</dt>
              <dd>
                {Number(invoice.warranty_days) > 0
                  ? `${formatQuantity(invoice.warranty_days)} يوم`
                  : "بدون"}
              </dd>
            </div>
            {payments.map((payment) => (
              <div key={payment.id} className="flex justify-between">
                <dt>
                  {paymentKindLabels[payment.kind]} ·{" "}
                  {paymentMethodLabels[
                    payment.method as keyof typeof paymentMethodLabels
                  ] ?? payment.method}
                  <span className="text-xs text-muted-foreground">
                    {" "}
                    ←{" "}
                    {payment.account === "custody"
                      ? "عهدة الفني"
                      : (accountLabels[payment.account] ?? payment.account)}
                  </span>
                </dt>
                <dd>
                  {payment.kind === "refund" ? "- " : ""}
                  {formatMoney(payment.amount)}
                </dd>
              </div>
            ))}
            {Number(invoice.change_due) > 0 && (
              <div className="flex justify-between">
                <dt>الباقي للعميل</dt>
                <dd>{formatMoney(invoice.change_due)}</dd>
              </div>
            )}
            <div className="flex justify-between font-bold">
              <dt>المدفوع</dt>
              <dd>{formatMoney(balance.paid)}</dd>
            </div>
            {owed > 0 && (
              <div className="flex justify-between font-bold text-destructive">
                <dt>على العميل</dt>
                <dd>{formatMoney(owed)}</dd>
              </div>
            )}
          </dl>
          {owed > 0 && permissions.has("finance.collect") && (
            <form
              action={collectDebt}
              className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm"
            >
              <h2 className="text-lg font-bold">تحصيل من الباقي</h2>
              <input type="hidden" name="invoice_id" value={invoice.id} />
              <input
                type="hidden"
                name="back"
                value={`/workspace/maintenance/invoices/${invoice.id}`}
              />
              <input type="hidden" name="key" value={crypto.randomUUID()} />
              <PaymentFields defaultAmount={owed} />
              <SubmitButton className="w-full">تحصيل</SubmitButton>
            </form>
          )}
          {invoice.note && (
            <p className="rounded-2xl border border-border bg-card p-4 text-sm shadow-sm">
              ملاحظة: {invoice.note}
            </p>
          )}
        </aside>
      </div>
    </WorkspaceShell>
  );
}
