import { History, ReceiptText, RotateCcw, Wallet } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { productTitle } from "@/modules/inventory/queries";
import {
  correctPurchaseInvoice,
  payPurchaseInvoice,
  resolvePurchaseClaim,
  returnPurchase,
} from "@/modules/purchasing/actions";
import { Attachments } from "@/modules/purchasing/attachments";
import {
  cashSourceLabels,
  invoiceStatus,
  paymentMethodLabels,
  purchasingMessage,
  returnStatus,
  settlementLabels,
} from "@/modules/purchasing/labels";
import { PayInvoiceFields } from "@/modules/purchasing/purchase-forms";
import { requireData } from "@/modules/purchasing/queries";
import {
  cairoToday,
  formatDate,
  formatDateTime,
  requirePurchasing,
} from "@/modules/purchasing/session";

type Invoice = {
  id: string;
  number: string;
  kind: string;
  supplier_id: string | null;
  supplier_label: string | null;
  supplier_invoice_number: string | null;
  order_id: string | null;
  invoice_date: string;
  items_total: number;
  discount: number;
  transport_cost: number;
  shipping_cost: number;
  freight_treatment: string;
  total: number;
  status: string;
  note: string | null;
  revision: number;
  created_at: string;
  suppliers: { name: string; phone: string | null } | null;
  purchase_orders: { number: string } | null;
};

type Line = {
  id: number;
  line_no: number;
  product_id: string;
  unit_id: number;
  quantity: number;
  quantity_base: number;
  unit_price: number;
  line_discount: number;
  net_amount: number;
  supplier_amount: number;
  unit_cost: number;
  products: {
    name: string;
    variant_label: string | null;
    sku: string;
    serialized: boolean;
  };
  units: { name: string };
};

type ReturnRow = {
  id: string;
  number: string;
  settlement: string;
  status: string;
  amount: number;
  refund_method: string | null;
  reason: string;
  created_at: string;
  resolution_note: string | null;
  purchase_return_lines: {
    id: number;
    invoice_line_id: number;
    quantity_base: number;
    bucket: string;
    amount: number;
  }[];
};

const box = "rounded-2xl border border-border bg-card p-5 shadow-sm";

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

function MethodSelect({ name = "refund_method" }: { name?: string }) {
  return (
    <Select name={name} defaultValue="cash">
      {Object.entries(paymentMethodLabels).map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </Select>
  );
}

export default async function PurchaseInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase, user } = await requirePurchasing();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const invoice = requireData(
    await supabase
      .from("purchase_invoices")
      .select(
        "id, number, kind, supplier_id, supplier_label, supplier_invoice_number, order_id, invoice_date, items_total, discount, transport_cost, shipping_cost, freight_treatment, total, status, note, revision, created_at, suppliers(name, phone), purchase_orders(number)",
      )
      .eq("id", id)
      .maybeSingle<Invoice>(),
    "invoice",
  );
  if (!invoice) notFound();

  const [linesResult, payment, returnsResult, revisions, balances] =
    await Promise.all([
      supabase
        .from("purchase_invoice_lines")
        .select(
          "id, line_no, product_id, unit_id, quantity, quantity_base, unit_price, line_discount, net_amount, supplier_amount, unit_cost, products(name, variant_label, sku, serialized), units(name)",
        )
        .eq("invoice_id", id)
        .order("line_no")
        .returns<Line[]>(),
      supabase
        .from("supplier_payments")
        .select(
          "number, amount, credit_used, method, cash_source, reference, paid_at",
        )
        .eq("invoice_id", id)
        .maybeSingle<{
          number: string;
          amount: number;
          credit_used: number;
          method: string | null;
          cash_source: string | null;
          reference: string | null;
          paid_at: string;
        }>(),
      supabase
        .from("purchase_returns")
        .select(
          "id, number, settlement, status, amount, refund_method, reason, created_at, resolution_note, purchase_return_lines(id, invoice_line_id, quantity_base, bucket, amount)",
        )
        .eq("invoice_id", id)
        .order("created_at")
        .returns<ReturnRow[]>(),
      supabase
        .from("purchase_invoice_revisions")
        .select("revision, reason, changed_at")
        .eq("invoice_id", id)
        .order("revision", { ascending: false })
        .returns<{ revision: number; reason: string; changed_at: string }[]>(),
      invoice.supplier_id
        ? supabase.rpc("supplier_balances", { as_of: null })
        : Promise.resolve({ data: [], error: null }),
    ]);
  const lines = requireData(linesResult, "invoice lines");
  const returns = requireData(returnsResult, "returns");
  const lots = lines.length
    ? requireData(
        await supabase
          .from("stock_lots")
          .select(
            "purchase_line_id, quantity_available, quantity_damaged, serial_number",
          )
          .in(
            "purchase_line_id",
            lines.map((line) => line.id),
          )
          .returns<
            {
              purchase_line_id: number;
              quantity_available: number;
              quantity_damaged: number;
              serial_number: string | null;
            }[]
          >(),
        "lots",
      )
    : [];
  const held = new Map<
    number,
    { available: number; damaged: number; serials: string[] }
  >();
  for (const lot of lots) {
    const entry = held.get(lot.purchase_line_id) ?? {
      available: 0,
      damaged: 0,
      serials: [],
    };
    entry.available += Number(lot.quantity_available);
    entry.damaged += Number(lot.quantity_damaged);
    if (
      lot.serial_number &&
      (Number(lot.quantity_available) || Number(lot.quantity_damaged))
    )
      entry.serials.push(lot.serial_number);
    held.set(lot.purchase_line_id, entry);
  }
  const lineNames = new Map(lines.map((line) => [line.id, line]));
  const credit = Number(
    (balances.data as { supplier_id: string; credit: number }[] | null)?.find(
      (entry) => entry.supplier_id === invoice.supplier_id,
    )?.credit ?? 0,
  );
  const purchase = invoice.kind === "purchase";
  const message = purchasingMessage(query.status);

  return (
    <WorkspaceShell
      title={`فاتورة شراء ${invoice.number}`}
      description={
        invoice.suppliers
          ? `${invoice.suppliers.name}${invoice.suppliers.phone ? ` — ${invoice.suppliers.phone}` : ""}`
          : (invoice.supplier_label ?? "بدون مورد مسجل")
      }
      icon={ReceiptText}
      user={user}
      back={{
        href: invoice.supplier_id
          ? `/workspace/purchasing/suppliers/${invoice.supplier_id}`
          : "/workspace/purchasing",
        label: invoice.supplier_id ? "صفحة المورد" : "المشتريات",
      }}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-2xl">
          {message.text}
        </StatusMessage>
      )}
      <div className="mb-6 flex flex-wrap items-center gap-3 text-sm">
        <Badge
          tone={invoiceStatus[invoice.status]?.tone}
          className="px-3 py-1 text-sm"
        >
          {invoiceStatus[invoice.status]?.label}
        </Badge>
        {!purchase && <Badge>رصيد افتتاحي</Badge>}
        <span>تاريخ الفاتورة: {formatDate(invoice.invoice_date)}</span>
        {invoice.supplier_invoice_number && (
          <span>
            رقم فاتورة المورد:{" "}
            <span dir="ltr">{invoice.supplier_invoice_number}</span>
          </span>
        )}
        {invoice.order_id && (
          <Link
            href={`/workspace/purchasing/orders/${invoice.order_id}`}
            className="text-primary hover:underline"
          >
            من أمر <span dir="ltr">{invoice.purchase_orders?.number}</span>
          </Link>
        )}
        {invoice.revision > 0 && (
          <Badge tone="info">اتصححت {invoice.revision} مرة</Badge>
        )}
      </div>
      {invoice.note && <p className="mb-4 text-sm">{invoice.note}</p>}

      {purchase && (
        <div className="mb-6 overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
          <table className="w-full min-w-[48rem] text-sm">
            <thead className="bg-surface text-muted-foreground">
              <tr>
                <th className="p-3 text-start font-bold">الصنف</th>
                <th className="p-3 text-start font-bold">الكمية</th>
                <th className="p-3 text-start font-bold">السعر</th>
                <th className="p-3 text-start font-bold">خصم</th>
                <th className="p-3 text-start font-bold">الصافي</th>
                <th className="p-3 text-start font-bold">
                  تكلفة الوحدة الأساسية
                </th>
                <th className="p-3 text-start font-bold">
                  باقي منها في المخزن
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => {
                const stock = held.get(line.id);
                return (
                  <tr key={line.id} className="border-t border-border">
                    <td className="p-3">
                      <Link
                        href={`/workspace/inventory/products/${line.product_id}`}
                        className="font-bold text-primary hover:underline"
                      >
                        {productTitle(line.products)}
                      </Link>
                      <span
                        className="ms-2 font-mono text-xs text-muted-foreground"
                        dir="ltr"
                      >
                        {line.products.sku}
                      </span>
                    </td>
                    <td className="p-3">
                      {formatQuantity(line.quantity)} {line.units.name}
                    </td>
                    <td className="p-3">{formatMoney(line.unit_price)}</td>
                    <td className="p-3">
                      {Number(line.line_discount)
                        ? formatMoney(line.line_discount)
                        : "—"}
                    </td>
                    <td className="p-3 font-bold">
                      {formatMoney(line.net_amount)}
                    </td>
                    <td className="p-3">{formatMoney(line.unit_cost)}</td>
                    <td className="p-3">
                      {formatQuantity(stock?.available)}
                      {stock?.damaged
                        ? ` + ${formatQuantity(stock.damaged)} تالف`
                        : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <dl className={`${box} mb-6 grid gap-2 text-sm sm:grid-cols-2`}>
        {purchase && (
          <>
            <dt className="text-muted-foreground">قيمة الأصناف</dt>
            <dd>{formatMoney(invoice.items_total)}</dd>
            <dt className="text-muted-foreground">خصم الفاتورة</dt>
            <dd>{formatMoney(invoice.discount)}</dd>
            <dt className="text-muted-foreground">نقل + شحن</dt>
            <dd>
              {formatMoney(
                Number(invoice.transport_cost) + Number(invoice.shipping_cost),
              )}{" "}
              <span className="text-muted-foreground">
                (
                {invoice.freight_treatment === "inventory"
                  ? "متوزع على تكلفة الأصناف"
                  : "مصروف منفصل"}
                )
              </span>
            </dd>
          </>
        )}
        <dt className="font-bold">إجمالي الفاتورة للمورد</dt>
        <dd className="text-lg font-extrabold">{formatMoney(invoice.total)}</dd>
      </dl>

      <section className={`${box} mb-6`}>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
          <Wallet aria-hidden className="size-5 text-primary" />
          الدفع
        </h2>
        {payment.data ? (
          <p className="text-sm">
            اتدفعت بالكامل ({payment.data.number}) يوم{" "}
            {formatDateTime(payment.data.paid_at)}:{" "}
            {Number(payment.data.amount) > 0 && (
              <>
                {formatMoney(payment.data.amount)}{" "}
                {paymentMethodLabels[payment.data.method ?? ""]}
                {payment.data.cash_source
                  ? ` ${cashSourceLabels[payment.data.cash_source]}`
                  : ""}
                {payment.data.reference ? ` (${payment.data.reference})` : ""}
              </>
            )}
            {Number(payment.data.credit_used) > 0 &&
              ` + ${formatMoney(payment.data.credit_used)} من رصيدنا عند المورد`}
          </p>
        ) : invoice.status === "paid" ? (
          <p className="text-sm">الفاتورة بصفر، مفيش دفع.</p>
        ) : (
          <form
            action={payPurchaseInvoice}
            className="grid gap-3 sm:grid-cols-2"
          >
            <input type="hidden" name="invoice_id" value={invoice.id} />
            <input type="hidden" name="key" value={crypto.randomUUID()} />
            <p className="text-sm sm:col-span-2">
              الفاتورة بتتدفع كلها مرة واحدة: {formatMoney(invoice.total)}.
            </p>
            <PayInvoiceFields credit={credit} />
            <SubmitButton
              pendingText="جاري الدفع…"
              className="justify-self-start"
            >
              دفع الفاتورة كلها
            </SubmitButton>
          </form>
        )}
      </section>

      {returns.length > 0 && (
        <section className={`${box} mb-6`}>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <RotateCcw aria-hidden className="size-5 text-primary" />
            المرتجعات والضمان
          </h2>
          <ul className="grid gap-4">
            {returns.map((entry) => (
              <li
                key={entry.id}
                className="rounded-xl border border-border p-3"
              >
                <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                  <strong dir="ltr">{entry.number}</strong>
                  <Badge tone={returnStatus[entry.status]?.tone}>
                    {returnStatus[entry.status]?.label}
                  </Badge>
                  <span>{settlementLabels[entry.settlement]}</span>
                  <span>قيمة: {formatMoney(entry.amount)}</span>
                  <span className="text-muted-foreground">
                    {formatDateTime(entry.created_at)}
                  </span>
                </div>
                <p className="text-sm">السبب: {entry.reason}</p>
                <ul className="mt-1 text-sm text-muted-foreground">
                  {entry.purchase_return_lines.map((line) => {
                    const source = lineNames.get(line.invoice_line_id);
                    return (
                      <li key={line.id}>
                        {source ? productTitle(source.products) : ""}:{" "}
                        {formatQuantity(line.quantity_base)}{" "}
                        {line.bucket === "damaged" ? "(تالف)" : ""}
                      </li>
                    );
                  })}
                </ul>
                {entry.resolution_note && (
                  <p className="mt-1 text-sm">
                    ملاحظة القرار: {entry.resolution_note}
                  </p>
                )}
                {entry.status === "claim_open" && (
                  <form
                    action={resolvePurchaseClaim}
                    className="mt-3 grid gap-3 sm:grid-cols-3"
                  >
                    <input type="hidden" name="invoice_id" value={invoice.id} />
                    <input type="hidden" name="return_id" value={entry.id} />
                    <input
                      type="hidden"
                      name="key"
                      value={crypto.randomUUID()}
                    />
                    <Field label="قرار المورد">
                      <Select name="resolution" defaultValue="replaced">
                        <option value="replaced">بدّل القطعة</option>
                        <option value="refunded">رجّع فلوس</option>
                        <option value="credited">رصيد لينا عنده</option>
                        <option value="rejected">رفض (القطعة ترجع تالف)</option>
                      </Select>
                    </Field>
                    <Field label="لو رجّع فلوس: إزاي؟">
                      <MethodSelect />
                    </Field>
                    <Field label="ملاحظة (اختياري)">
                      <Input name="note" maxLength={500} />
                    </Field>
                    {entry.purchase_return_lines
                      .filter(
                        (line) =>
                          lineNames.get(line.invoice_line_id)?.products
                            .serialized,
                      )
                      .map((line) => (
                        <Field
                          key={line.id}
                          label={`سيريالات البديل: ${productTitle(lineNames.get(line.invoice_line_id)!.products)}`}
                          className="sm:col-span-3"
                        >
                          <textarea
                            name={`replacement_${line.id}`}
                            dir="ltr"
                            rows={2}
                            className="rounded-lg border border-input bg-background p-2 font-mono text-sm"
                          />
                        </Field>
                      ))}
                    <SubmitButton
                      variant="secondary"
                      className="justify-self-start"
                    >
                      تسجيل القرار
                    </SubmitButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {purchase && (
        <details className={`${box} mb-6`}>
          <summary className="cursor-pointer text-lg font-bold">
            <RotateCcw
              aria-hidden
              className="me-2 inline size-5 text-primary"
            />
            مرتجع للمورد (سليم أو تالف أو ضمان)
          </summary>
          <form action={returnPurchase} className="mt-4 grid gap-4">
            <input type="hidden" name="invoice_id" value={invoice.id} />
            <input type="hidden" name="key" value={crypto.randomUUID()} />
            {lines.map((line) => {
              const stock = held.get(line.id);
              if (!stock || (!stock.available && !stock.damaged)) return null;
              return (
                <fieldset
                  key={line.id}
                  className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-4"
                >
                  <legend className="px-1 text-sm font-bold">
                    {productTitle(line.products)} — متاح{" "}
                    {formatQuantity(stock.available)}
                    {stock.damaged
                      ? `، تالف ${formatQuantity(stock.damaged)}`
                      : ""}{" "}
                    (بالوحدة الأساسية)
                  </legend>
                  <input type="hidden" name="line_id" value={line.id} />
                  <input
                    type="hidden"
                    name={`unit_${line.id}`}
                    value={line.unit_id}
                  />
                  <Field label={`الكمية (${line.units.name})`}>
                    <Input
                      name={`quantity_${line.id}`}
                      inputMode="decimal"
                      placeholder="0"
                    />
                  </Field>
                  <Field label="من">
                    <Select name={`bucket_${line.id}`} defaultValue="available">
                      <option value="available">المتاح (سليم)</option>
                      <option value="damaged">التالف</option>
                    </Select>
                  </Field>
                  {line.products.serialized && (
                    <>
                      <Field label={`السيريالات (${stock.serials.join("، ")})`}>
                        <textarea
                          name={`serials_${line.id}`}
                          dir="ltr"
                          rows={2}
                          className="rounded-lg border border-input bg-background p-2 font-mono text-sm"
                        />
                      </Field>
                      <Field label="سيريالات البديل (لو تبديل فوري)">
                        <textarea
                          name={`replacement_${line.id}`}
                          dir="ltr"
                          rows={2}
                          className="rounded-lg border border-input bg-background p-2 font-mono text-sm"
                        />
                      </Field>
                    </>
                  )}
                </fieldset>
              );
            })}
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="المورد هيعمل إيه؟">
                <Select
                  name="settlement"
                  defaultValue={invoice.status === "paid" ? "refund" : "credit"}
                >
                  {Object.entries(settlementLabels).map(([value, label]) => (
                    <option
                      key={value}
                      value={value}
                      disabled={
                        (value === "refund" && invoice.status !== "paid") ||
                        (value === "credit" && !invoice.supplier_id)
                      }
                    >
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="لو رجّع فلوس: إزاي؟">
                <MethodSelect />
              </Field>
              <Field label="السبب">
                <Input name="reason" required maxLength={500} />
              </Field>
            </div>
            <p className="text-xs text-muted-foreground">
              قيمة المرتجع بتتحسب بسعر الفاتورة بعد الخصم. فاتورة آجل: المرتجع
              بيبقى رصيد لينا عند المورد نستخدمه وإحنا بندفع.
            </p>
            <SubmitButton variant="secondary" className="justify-self-start">
              تسجيل المرتجع
            </SubmitButton>
          </form>
        </details>
      )}

      {purchase && (
        <details className={`${box} mb-6`}>
          <summary className="cursor-pointer text-lg font-bold">
            <History aria-hidden className="me-2 inline size-5 text-primary" />
            تصحيح الفاتورة
          </summary>
          <form action={correctPurchaseInvoice} className="mt-4 grid gap-4">
            <input type="hidden" name="invoice_id" value={invoice.id} />
            <input type="hidden" name="key" value={crypto.randomUUID()} />
            <p className="text-sm text-muted-foreground">
              رقم فاتورة المورد والتاريخ والملاحظات بيتصححوا في أي وقت. الكميات
              والأسعار والخصم والنقل بيتصححوا بس لو الفاتورة آجل ومحدش لمس
              بضاعتها ومفيش عليها مرتجع. النسخة القديمة بتتحفظ.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="رقم فاتورة المورد">
                <Input
                  name="supplier_invoice_number"
                  dir="ltr"
                  maxLength={60}
                  defaultValue={invoice.supplier_invoice_number ?? ""}
                />
              </Field>
              <Field label="التاريخ">
                <Input
                  type="date"
                  name="invoice_date"
                  defaultValue={invoice.invoice_date}
                  max={cairoToday()}
                />
              </Field>
              <Field label="ملاحظات">
                <Input
                  name="note"
                  maxLength={500}
                  defaultValue={invoice.note ?? ""}
                />
              </Field>
            </div>
            {lines.map((line) => (
              <fieldset
                key={line.id}
                className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-3"
              >
                <legend className="px-1 text-sm font-bold">
                  {productTitle(line.products)}
                </legend>
                <Field label={`الكمية (${line.units.name})`}>
                  <Input
                    name={`quantity_${line.id}`}
                    inputMode="decimal"
                    defaultValue={String(Number(line.quantity))}
                  />
                </Field>
                <Field label="سعر الوحدة">
                  <Input
                    name={`unit_price_${line.id}`}
                    inputMode="decimal"
                    defaultValue={String(Number(line.unit_price))}
                  />
                </Field>
                <Field label="خصم السطر">
                  <Input
                    name={`line_discount_${line.id}`}
                    inputMode="decimal"
                    defaultValue={String(Number(line.line_discount))}
                  />
                </Field>
              </fieldset>
            ))}
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="خصم الفاتورة">
                <Input
                  name="discount"
                  inputMode="decimal"
                  defaultValue={String(Number(invoice.discount))}
                />
              </Field>
              <Field label="نقل">
                <Input
                  name="transport_cost"
                  inputMode="decimal"
                  defaultValue={String(Number(invoice.transport_cost))}
                />
              </Field>
              <Field label="شحن">
                <Input
                  name="shipping_cost"
                  inputMode="decimal"
                  defaultValue={String(Number(invoice.shipping_cost))}
                />
              </Field>
              <Field label="النقل والشحن">
                <Select
                  name="freight_treatment"
                  defaultValue={invoice.freight_treatment}
                >
                  <option value="inventory">على تكلفة الأصناف</option>
                  <option value="expense">مصروف منفصل</option>
                </Select>
              </Field>
            </div>
            <Field label="سبب التصحيح">
              <Input name="reason" required maxLength={500} />
            </Field>
            <SubmitButton variant="secondary" className="justify-self-start">
              حفظ التصحيح
            </SubmitButton>
          </form>
          {(revisions.data ?? []).length > 0 && (
            <ul className="mt-4 grid gap-1 text-sm">
              {(revisions.data ?? []).map((revision) => (
                <li key={revision.revision}>
                  تصحيح {revision.revision}: {revision.reason} —{" "}
                  {formatDateTime(revision.changed_at)}
                </li>
              ))}
            </ul>
          )}
        </details>
      )}

      {purchase && (
        <Attachments
          supabase={supabase}
          documentType="purchase_invoice"
          documentId={invoice.id}
        />
      )}
    </WorkspaceShell>
  );
}
