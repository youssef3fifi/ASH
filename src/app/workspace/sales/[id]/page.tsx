import { Pencil, Printer } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MoreDetails } from "@/components/more-details";
import { PageTabs, pickTab } from "@/components/page-tabs";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { isUuid } from "@/modules/inventory/parse";
import { cairoBusinessDate } from "@/lib/business-date";
import {
  AfterSaleHistory,
  ReturnForm,
  WarrantyForm,
} from "@/modules/money/after-sale";
import { moneyMessage } from "@/modules/money/labels";
import { daysBetween, RETURN_WINDOW_DAYS } from "@/modules/money/payload";
import { loadAfterSale } from "@/modules/money/queries";
import { cancelSale } from "@/modules/sales/actions";
import {
  accountLabels,
  invoiceLabel,
  invoiceStatus,
  paymentMethodLabels,
  salesMessage,
} from "@/modules/sales/labels";
import {
  employeeNames,
  loadInvoice,
  loadOpenShift,
  loadRevisions,
} from "@/modules/sales/queries";
import {
  formatDateTime,
  requireAnyPermission,
  salesReadCodes,
} from "@/modules/sales/session";

type SnapshotLine = {
  description: string;
  quantity: number;
  unit_name: string | null;
  final_amount: number;
};

export default async function InvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string; tab?: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase, employee, permissions } = await requireAnyPermission(
    ...salesReadCodes,
  );
  const query = await searchParams;
  const loaded = await loadInvoice(supabase, id);
  if (!loaded) notFound();
  const { invoice, lines, payments } = loaded;
  const handlesReturns =
    invoice.status === "final" &&
    (permissions.has("sales.returns") || permissions.has("sales.return_late"));
  const tab = pickTab(query.tab, [
    "details",
    ...(handlesReturns ? ["return", "warranty"] : []),
    "history",
  ]);
  const message = salesMessage(query.status) ?? moneyMessage(query.status);
  const afterSale = await loadAfterSale(supabase, id, [
    ...new Set(
      lines.flatMap((line) => (line.product_id ? [line.product_id] : [])),
    ),
  ]);
  const hasAfterSale =
    afterSale.returns.length > 0 || afterSale.claims.length > 0;
  const age = daysBetween(
    cairoBusinessDate(new Date(invoice.created_at)),
    cairoBusinessDate(new Date()),
  );
  const refundMethod =
    [...payments].sort((a, b) => Number(b.amount) - Number(a.amount))[0]
      ?.method ?? "cash";

  const shift = permissions.has("shifts.manage_own")
    ? await loadOpenShift(supabase, employee.id)
    : null;
  const correctHistory = permissions.has("sales.correct_history");
  const ownCurrent =
    invoice.cashier_id === employee.id &&
    permissions.has("sales.correct_own_shift") &&
    shift?.id === invoice.shift_id;
  const canChange =
    invoice.status === "final" &&
    !hasAfterSale &&
    (correctHistory || ownCurrent);
  const revisions = tab === "history" ? await loadRevisions(supabase, id) : [];
  const names = await employeeNames(
    supabase,
    revisions.map((entry) => entry.changed_by),
  ).catch(() => new Map<string, string>());
  const status = invoiceStatus[invoice.status];

  return (
    <WorkspaceShell
      title={invoiceLabel(invoice.number)}
      description={`${formatDateTime(invoice.created_at)} · ${invoice.cashier_name}`}
      back={{ href: "/workspace/sales", label: "كل الفواتير" }}
      actions={
        <>
          <Link
            href={`/receipt/${invoice.id}?print=1`}
            target="_blank"
            className={buttonClass("secondary")}
          >
            <Printer aria-hidden />
            طباعة
          </Link>
          {canChange && (
            <Link
              href={`/workspace/pos?edit=${invoice.id}`}
              className={buttonClass("secondary")}
            >
              <Pencil aria-hidden />
              تعديل
            </Link>
          )}
        </>
      }
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <PageTabs
        tabs={[
          { value: "details", label: "الفاتورة" },
          ...(handlesReturns
            ? [
                { value: "return", label: "مرتجع" },
                { value: "warranty", label: "ضمان" },
              ]
            : []),
          { value: "history", label: "التعديلات" },
        ]}
        active={tab}
        basePath={`/workspace/sales/${invoice.id}`}
        label="أقسام الفاتورة"
      />

      {tab === "return" ? (
        <ReturnForm
          invoiceId={invoice.id}
          lines={lines}
          remaining={afterSale.returnable}
          method={refundMethod}
          windowClosed={
            age > RETURN_WINDOW_DAYS && !permissions.has("sales.return_late")
          }
        />
      ) : tab === "warranty" ? (
        <WarrantyForm
          invoiceId={invoice.id}
          lines={lines}
          remaining={afterSale.returnable}
          warrantyDays={afterSale.warrantyDays}
          age={age}
          method={refundMethod}
        />
      ) : tab === "details" ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={status.tone}>{status.label}</Badge>
              <span className="text-sm">
                {invoice.customer_name
                  ? `${invoice.customer_name} · ${invoice.customer_phone ?? ""}`
                  : "عميل نقدي"}
              </span>
              {invoice.revision > 0 && <Badge tone="info">متعدلة</Badge>}
            </div>
            {invoice.status === "cancelled" && (
              <StatusMessage tone="error">
                {`اتلغت ${formatDateTime(invoice.cancelled_at)}: ${invoice.cancel_reason ?? ""}`}
              </StatusMessage>
            )}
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
                      {Number(line.line_discount) > 0 &&
                        ` − خصم ${formatMoney(line.line_discount)}`}
                    </p>
                    {line.serials?.length > 0 && (
                      <p
                        dir="ltr"
                        className="text-end text-xs text-muted-foreground"
                      >
                        {line.serials.join(", ")}
                      </p>
                    )}
                    {line.below_minimum && (
                      <Badge tone="accent">أقل من الحد</Badge>
                    )}
                  </div>
                  <span className="shrink-0 font-bold">
                    {formatMoney(line.final_amount)}
                  </span>
                </li>
              ))}
            </ul>
            <AfterSaleHistory
              lines={lines}
              returns={afterSale.returns}
              claims={afterSale.claims}
            />
          </section>
          <aside className="space-y-3">
            <dl className="space-y-1 rounded-2xl border border-border bg-card p-4 text-sm shadow-sm">
              <div className="flex justify-between">
                <dt>الأصناف</dt>
                <dd>{formatMoney(invoice.items_total)}</dd>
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
              {payments.map((payment) => (
                <div key={payment.method} className="flex justify-between">
                  <dt>
                    {paymentMethodLabels[payment.method]}
                    <span className="text-xs text-muted-foreground">
                      {" "}
                      ← {accountLabels[payment.account] ?? payment.account}
                    </span>
                  </dt>
                  <dd>{formatMoney(payment.tendered ?? payment.amount)}</dd>
                </div>
              ))}
              {Number(invoice.change_due) > 0 && (
                <div className="flex justify-between">
                  <dt>الباقي</dt>
                  <dd>{formatMoney(invoice.change_due)}</dd>
                </div>
              )}
            </dl>
            {(invoice.customer_note || invoice.internal_note) && (
              <div className="space-y-1 rounded-2xl border border-border bg-card p-4 text-sm shadow-sm">
                {invoice.customer_note && (
                  <p>ملاحظة الإيصال: {invoice.customer_note}</p>
                )}
                {invoice.internal_note && (
                  <p>ملاحظة داخلية: {invoice.internal_note}</p>
                )}
              </div>
            )}
            {canChange && (
              <MoreDetails title="إلغاء الفاتورة">
                <form action={cancelSale} className="space-y-3">
                  <input type="hidden" name="invoice_id" value={invoice.id} />
                  <input type="hidden" name="key" value={crypto.randomUUID()} />
                  <label className="grid gap-1">
                    <span className="font-bold">سبب الإلغاء</span>
                    <Input name="reason" required maxLength={500} />
                  </label>
                  <p className="text-sm text-muted-foreground">
                    البضاعة هترجع المخزن والفلوس هتخرج من نفس الحساب.
                  </p>
                  <SubmitButton
                    variant="destructive"
                    pendingText="جاري الإلغاء…"
                    className="w-full"
                  >
                    إلغاء الفاتورة
                  </SubmitButton>
                </form>
              </MoreDetails>
            )}
            {invoice.status === "final" && hasAfterSale && (
              <p className="text-sm text-muted-foreground">
                الفاتورة عليها مرتجع أو ضمان، فمينفعش تتعدل أو تتلغي.
              </p>
            )}
            {invoice.status === "final" &&
              !hasAfterSale &&
              !canChange &&
              permissions.has("sales.checkout") && (
                <p className="text-sm text-muted-foreground">
                  الفاتورة دي من وردية قديمة. التعديل أو الإلغاء من المدير.
                </p>
              )}
          </aside>
        </div>
      ) : revisions.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
          الفاتورة متعدلتش.
        </p>
      ) : (
        <ol className="space-y-3">
          {revisions.map((entry) => {
            const before =
              (entry.before as { lines?: SnapshotLine[] }).lines ?? [];
            return (
              <li
                key={entry.id}
                className="rounded-2xl border border-border bg-card p-4 shadow-sm"
              >
                <p className="font-bold">
                  {entry.action === "cancel" ? "إلغاء" : "تعديل"} ·{" "}
                  {formatDateTime(entry.changed_at)} ·{" "}
                  {(entry.changed_by && names.get(entry.changed_by)) ?? "—"}
                </p>
                {entry.reason && (
                  <p className="text-sm">السبب: {entry.reason}</p>
                )}
                <p className="text-sm text-muted-foreground">
                  الإجمالي قبل: {formatMoney(Number(entry.before.total ?? 0))}
                  {entry.action === "edit" &&
                    ` · بعد: ${formatMoney(Number(entry.after.total ?? 0))}`}
                </p>
                {before.length > 0 && (
                  <MoreDetails title="البنود قبل التغيير" className="mt-2">
                    <ul className="space-y-1 text-sm">
                      {before.map((line, index) => (
                        <li key={index} className="flex justify-between gap-2">
                          <span>
                            {line.description} × {formatQuantity(line.quantity)}{" "}
                            {line.unit_name ?? ""}
                          </span>
                          <span>{formatMoney(line.final_amount)}</span>
                        </li>
                      ))}
                    </ul>
                  </MoreDetails>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </WorkspaceShell>
  );
}
