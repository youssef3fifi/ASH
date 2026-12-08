import { FileText, Save, Truck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { PageTabs, pickTab } from "@/components/page-tabs";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney } from "@/modules/inventory/labels";
import {
  recordSupplierOpening,
  saveSupplier,
} from "@/modules/purchasing/actions";
import {
  ledgerKindLabels,
  purchasingMessage,
} from "@/modules/purchasing/labels";
import {
  requireData,
  supplierColumns,
  type Supplier,
  type SupplierBalance,
} from "@/modules/purchasing/queries";
import {
  addDays,
  cairoDayStart,
  cairoToday,
  formatDate,
  formatDateTime,
  requirePurchasing,
} from "@/modules/purchasing/session";

type LedgerRow = {
  id: number;
  occurred_at: string;
  kind: string;
  payable_change: number;
  credit_change: number;
  money: number;
  document_type: string | null;
  document_id: string | null;
  note: string | null;
};

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function runningBalances(rows: LedgerRow[], payable: number, credit: number) {
  return rows.map((row) => {
    payable += Number(row.payable_change);
    credit += Number(row.credit_change);
    return { ...row, payable, credit };
  });
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`grid content-start gap-1.5 ${className ?? ""}`}>
      <span className="text-sm font-bold">{label}</span>
      {children}
    </label>
  );
}

export default async function SupplierPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    status?: string;
    from?: string;
    to?: string;
    tab?: string;
  }>;
}) {
  const { supabase } = await requirePurchasing();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const today = cairoToday();
  const to = datePattern.test(query.to ?? "") ? query.to! : today;
  const from = datePattern.test(query.from ?? "")
    ? query.from!
    : addDays(to, -90);
  const fromInstant = cairoDayStart(from);
  const toInstant = cairoDayStart(addDays(to, 1));

  const supplierResult = await supabase
    .from("suppliers")
    .select(supplierColumns)
    .eq("id", id)
    .maybeSingle<Supplier>();
  const supplier = requireData(supplierResult, "supplier");
  if (!supplier) notFound();

  const [now, opening, ledger, unpaid, invoiceNumbers] = await Promise.all([
    supabase.rpc("supplier_balances", { as_of: null }),
    supabase.rpc("supplier_balances", { as_of: fromInstant }),
    supabase
      .from("supplier_ledger")
      .select(
        "id, occurred_at, kind, payable_change, credit_change, money, document_type, document_id, note",
      )
      .eq("supplier_id", id)
      .gte("occurred_at", fromInstant)
      .lt("occurred_at", toInstant)
      .order("occurred_at")
      .order("id")
      .returns<LedgerRow[]>(),
    supabase
      .from("purchase_invoices")
      .select("id, number, invoice_date, total, status")
      .eq("supplier_id", id)
      .eq("status", "unpaid")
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
    supabase
      .from("purchase_invoices")
      .select("id, number")
      .eq("supplier_id", id)
      .returns<{ id: string; number: string }[]>(),
  ]);
  const balance = requireData<SupplierBalance[]>(now, "balances").find(
    (entry) => entry.supplier_id === id,
  );
  const start = requireData<SupplierBalance[]>(opening, "balances").find(
    (entry) => entry.supplier_id === id,
  );
  const returnNumbers = await supabase
    .from("purchase_returns")
    .select("id, number, invoice_id")
    .eq("supplier_id", id)
    .returns<{ id: string; number: string; invoice_id: string }[]>();
  const documents = new Map<string, { number: string; href: string }>();
  for (const invoice of invoiceNumbers.data ?? [])
    documents.set(invoice.id, {
      number: invoice.number,
      href: `/workspace/purchasing/invoices/${invoice.id}`,
    });
  for (const entry of returnNumbers.data ?? [])
    documents.set(entry.id, {
      number: entry.number,
      href: `/workspace/purchasing/invoices/${entry.invoice_id}`,
    });

  const rows = runningBalances(
    requireData(ledger, "statement"),
    Number(start?.payable ?? 0),
    Number(start?.credit ?? 0),
  );
  const message = purchasingMessage(query.status);
  const tabs = [
    { value: "account", label: "الحساب" },
    { value: "details", label: "بيانات المورد" },
  ];
  const tab = pickTab(
    query.tab,
    tabs.map((entry) => entry.value),
  );

  return (
    <WorkspaceShell
      title={supplier.name}
      description={supplier.company ?? undefined}
      icon={Truck}
      back={{ href: "/workspace/purchasing/suppliers", label: "الموردين" }}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <dl className="mb-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <dt className="text-sm text-muted-foreground">علينا للمورد</dt>
          <dd
            className={`text-2xl font-extrabold ${Number(balance?.payable) > 0 ? "text-destructive" : ""}`}
          >
            {formatMoney(balance?.payable)}
          </dd>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <dt className="text-sm text-muted-foreground">
            رصيدنا عند المورد (من المرتجعات)
          </dt>
          <dd className="text-2xl font-extrabold">
            {formatMoney(balance?.credit)}
          </dd>
        </div>
      </dl>

      <PageTabs
        tabs={tabs}
        active={tab}
        basePath={`/workspace/purchasing/suppliers/${supplier.id}`}
        label="أقسام المورد"
      />

      {tab === "account" && (unpaid.data ?? []).length > 0 && (
        <section className="mb-6 rounded-2xl border border-border bg-card p-5 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">فواتير آجل لسه متدفعتش</h2>
          <ul className="grid gap-2">
            {(unpaid.data ?? []).map((invoice) => (
              <li
                key={invoice.id}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <Link
                  href={`/workspace/purchasing/invoices/${invoice.id}`}
                  className="font-bold text-primary hover:underline"
                >
                  <span dir="ltr">{invoice.number}</span> —{" "}
                  {formatDate(invoice.invoice_date)}
                </Link>
                <span className="font-bold">{formatMoney(invoice.total)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === "account" && (
        <section className="mb-6 rounded-2xl border border-border bg-card p-5 shadow-sm">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <FileText aria-hidden className="size-5 text-primary" />
            كشف حساب المورد
          </h2>
          <form className="mb-4 flex flex-wrap items-end gap-3">
            <Field label="من">
              <Input type="date" name="from" defaultValue={from} max={today} />
            </Field>
            <Field label="إلى">
              <Input type="date" name="to" defaultValue={to} max={today} />
            </Field>
            <button className={buttonClass("secondary")}>عرض</button>
          </form>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <thead className="bg-surface text-muted-foreground">
                <tr>
                  <th className="p-2 text-start font-bold">التاريخ</th>
                  <th className="p-2 text-start font-bold">البيان</th>
                  <th className="p-2 text-start font-bold">المستند</th>
                  <th className="p-2 text-start font-bold">علينا</th>
                  <th className="p-2 text-start font-bold">رصيدنا عنده</th>
                  <th className="p-2 text-start font-bold">فلوس</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-border bg-surface/50">
                  <td className="p-2">{formatDate(from)}</td>
                  <td className="p-2 font-bold" colSpan={2}>
                    الرصيد في بداية الفترة
                  </td>
                  <td className="p-2 font-bold">
                    {formatMoney(start?.payable)}
                  </td>
                  <td className="p-2 font-bold">
                    {formatMoney(start?.credit)}
                  </td>
                  <td className="p-2" />
                </tr>
                {rows.map((row) => {
                  const document = row.document_id
                    ? documents.get(row.document_id)
                    : undefined;
                  return (
                    <tr key={row.id} className="border-t border-border">
                      <td className="p-2">{formatDateTime(row.occurred_at)}</td>
                      <td className="p-2">
                        {ledgerKindLabels[row.kind] ?? row.kind}
                        {row.note && (
                          <span className="block text-xs text-muted-foreground">
                            {row.note}
                          </span>
                        )}
                      </td>
                      <td className="p-2">
                        {document ? (
                          <Link
                            href={document.href}
                            className="text-primary hover:underline"
                            dir="ltr"
                          >
                            {document.number}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="p-2">
                        {formatMoney(row.payable)}
                        {Number(row.payable_change) !== 0 && (
                          <span
                            className="block text-xs text-muted-foreground"
                            dir="ltr"
                          >
                            {Number(row.payable_change) > 0 ? "+" : ""}
                            {formatMoney(row.payable_change)}
                          </span>
                        )}
                      </td>
                      <td className="p-2">
                        {formatMoney(row.credit)}
                        {Number(row.credit_change) !== 0 && (
                          <span
                            className="block text-xs text-muted-foreground"
                            dir="ltr"
                          >
                            {Number(row.credit_change) > 0 ? "+" : ""}
                            {formatMoney(row.credit_change)}
                          </span>
                        )}
                      </td>
                      <td className="p-2">
                        {Number(row.money) > 0
                          ? `دفعنا ${formatMoney(row.money)}`
                          : Number(row.money) < 0
                            ? `رجعلنا ${formatMoney(-row.money)}`
                            : "—"}
                      </td>
                    </tr>
                  );
                })}
                {!rows.length && (
                  <tr>
                    <td
                      colSpan={6}
                      className="p-4 text-center text-muted-foreground"
                    >
                      مفيش حركات في الفترة دي.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "details" && (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <form
            action={saveSupplier}
            className="grid gap-3 rounded-2xl border border-border bg-card p-5 shadow-sm"
          >
            <input type="hidden" name="id" value={supplier.id} />
            <h2 className="text-lg font-bold">بيانات المورد</h2>
            <Field label="الاسم">
              <Input
                name="name"
                required
                maxLength={120}
                defaultValue={supplier.name}
              />
            </Field>
            <Field label="الشركة">
              <Input
                name="company"
                maxLength={120}
                defaultValue={supplier.company ?? ""}
              />
            </Field>
            <Field label="الموبايل">
              <Input
                name="phone"
                inputMode="tel"
                dir="ltr"
                defaultValue={supplier.phone ?? ""}
              />
            </Field>
            <Field label="العنوان">
              <Input
                name="address"
                maxLength={300}
                defaultValue={supplier.address ?? ""}
              />
            </Field>
            <Field label="ملاحظات">
              <textarea
                name="notes"
                maxLength={1000}
                rows={2}
                defaultValue={supplier.notes ?? ""}
                className="rounded-lg border border-input bg-background p-2"
              />
            </Field>
            <Field label="الحالة">
              <Select name="active" defaultValue={String(supplier.active)}>
                <option value="true">نشط</option>
                <option value="false">موقوف</option>
              </Select>
            </Field>
            <SubmitButton className="justify-self-start">
              <Save aria-hidden />
              حفظ التعديلات
            </SubmitButton>
          </form>

          <form
            action={recordSupplierOpening}
            className="grid gap-3 rounded-2xl border border-border bg-card p-5 shadow-sm"
          >
            <input type="hidden" name="supplier_id" value={supplier.id} />
            <input type="hidden" name="key" value={crypto.randomUUID()} />
            <h2 className="text-lg font-bold">رصيد افتتاحي</h2>
            <p className="text-sm text-muted-foreground">
              اللي كان عليك أو ليك عند المورد قبل ما نبدأ النظام.
            </p>
            <Field label="النوع">
              <Select name="kind" defaultValue="payable">
                <option value="payable">علينا للمورد</option>
                <option value="credit">لينا رصيد عند المورد</option>
              </Select>
            </Field>
            <Field label="المبلغ">
              <Input name="amount" inputMode="decimal" required />
            </Field>
            <Field label="ملاحظة (اختياري)">
              <Input name="note" maxLength={500} />
            </Field>
            <SubmitButton className="justify-self-start">
              تسجيل الرصيد
            </SubmitButton>
          </form>
        </div>
      )}
      {!supplier.active && (
        <Badge tone="danger" className="mt-4">
          المورد موقوف
        </Badge>
      )}
    </WorkspaceShell>
  );
}
