import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { paymentMethods } from "@/modules/sales/cart";
import { paymentMethodLabels } from "@/modules/sales/labels";
import type { InvoiceLine } from "@/modules/sales/queries";
import { formatDateTime } from "@/modules/sales/session";
import { claimWarranty, createReturn } from "./actions";
import {
  conditionLabels,
  returnLabel,
  warrantyLabel,
  warrantyOutcomeLabels,
} from "./labels";
import type { ReturnEntry, WarrantyEntry } from "./queries";

type Remaining = Map<number, { unitsOut: number; serials: string[] }>;

const serialBox =
  "min-h-20 w-full rounded-lg border border-input bg-background p-3 text-sm";

function MethodSelect({
  name,
  defaultValue,
}: {
  name: string;
  defaultValue: string;
}) {
  return (
    <Select name={name} defaultValue={defaultValue} className="w-full">
      {paymentMethods.map((method) => (
        <option key={method} value={method}>
          {paymentMethodLabels[method]}
        </option>
      ))}
    </Select>
  );
}

/** «مرتجع»: how many of each line come back, in what condition, and how the money goes back. */
export function ReturnForm({
  invoiceId,
  lines,
  remaining,
  method,
  windowClosed,
}: {
  invoiceId: string;
  lines: InvoiceLine[];
  remaining: Remaining;
  method: string;
  windowClosed: boolean;
}) {
  const open = lines.filter(
    (line) =>
      line.kind === "product" && (remaining.get(line.id)?.unitsOut ?? 0) > 0,
  );
  if (windowClosed)
    return (
      <StatusMessage tone="error" className="max-w-xl">
        عدّى ١٤ يوم على الفاتورة. المرتجع دلوقتي من المدير بس.
      </StatusMessage>
    );
  if (!open.length)
    return (
      <p className="max-w-xl rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
        كل أصناف الفاتورة رجعت.
      </p>
    );
  return (
    <form action={createReturn} className="max-w-2xl space-y-4">
      <input type="hidden" name="invoice_id" value={invoiceId} />
      <input type="hidden" name="key" value={crypto.randomUUID()} />
      <p className="text-muted-foreground">
        اكتب كمية الصنف اللي راجع بس. الفلوس بتترد بسعره بعد الخصم.
      </p>
      <ul className="space-y-3">
        {open.map((line) => {
          const left = remaining.get(line.id);
          return (
            <li
              key={line.id}
              className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm"
            >
              <input type="hidden" name="line_id" value={line.id} />
              <div>
                <p className="font-bold">{line.description}</p>
                <p className="text-sm text-muted-foreground">
                  {`فاضل مع العميل ${formatQuantity(left?.unitsOut ?? 0)} ${line.unit_name ?? ""}`}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1">
                  <span className="text-sm font-bold">الكمية الراجعة</span>
                  <Input
                    name="quantity"
                    inputMode="decimal"
                    placeholder="٠"
                    aria-label={`الكمية الراجعة من ${line.description}`}
                  />
                </label>
                <label className="grid gap-1">
                  <span className="text-sm font-bold">حالتها</span>
                  <Select name="condition" defaultValue="good">
                    {Object.entries(conditionLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </label>
              </div>
              {line.serials?.length > 0 ? (
                <label className="grid gap-1">
                  <span className="text-sm font-bold">
                    سيريال القطع الراجعة (سيريال في كل سطر)
                  </span>
                  <textarea
                    name="serials"
                    dir="ltr"
                    rows={2}
                    className={serialBox}
                    placeholder={left?.serials.join("\n")}
                  />
                </label>
              ) : (
                <input type="hidden" name="serials" value="" />
              )}
            </li>
          );
        })}
      </ul>
      <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="font-bold">ترجّع الفلوس إزاي</span>
          <MethodSelect name="refund_method" defaultValue={method} />
        </label>
        <label className="grid gap-1">
          <span className="font-bold">السبب (اختياري)</span>
          <Input name="reason" maxLength={500} />
        </label>
      </div>
      <SubmitButton className="w-full sm:w-auto" pendingText="جاري التسجيل…">
        تأكيد المرتجع
      </SubmitButton>
    </form>
  );
}

/** «ضمان»: a faulty unit is swapped for one from stock, or refunded when none is left. */
export function WarrantyForm({
  invoiceId,
  lines,
  remaining,
  warrantyDays,
  age,
  method,
}: {
  invoiceId: string;
  lines: InvoiceLine[];
  remaining: Remaining;
  warrantyDays: Map<string, number>;
  age: number;
  method: string;
}) {
  const covered = lines.filter((line) => {
    const days = line.product_id ? (warrantyDays.get(line.product_id) ?? 0) : 0;
    return (
      line.kind === "product" &&
      days > 0 &&
      age <= days &&
      (remaining.get(line.id)?.unitsOut ?? 0) > 0
    );
  });
  if (!covered.length)
    return (
      <p className="max-w-xl rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
        مفيش صنف في الفاتورة دي عليه ضمان لسه شغال.
      </p>
    );
  return (
    <ul className="max-w-2xl space-y-4">
      {covered.map((line) => {
        const days = warrantyDays.get(line.product_id ?? "") ?? 0;
        const serialized = line.serials?.length > 0;
        return (
          <li
            key={line.id}
            className="rounded-2xl border border-border bg-card p-4 shadow-sm"
          >
            <p className="font-bold">{line.description}</p>
            <p className="mb-3 text-sm text-muted-foreground">
              {`ضمان ${formatQuantity(days)} يوم · فاضل ${formatQuantity(days - age)} يوم`}
            </p>
            <form action={claimWarranty} className="space-y-3">
              <input type="hidden" name="invoice_id" value={invoiceId} />
              <input type="hidden" name="line_id" value={line.id} />
              <input type="hidden" name="key" value={crypto.randomUUID()} />
              <div className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
                <label className="grid gap-1">
                  <span className="text-sm font-bold">الكمية</span>
                  <Input name="quantity" inputMode="decimal" defaultValue="1" />
                </label>
                <label className="grid gap-1">
                  <span className="text-sm font-bold">العطل</span>
                  <Input name="fault" required maxLength={500} />
                </label>
              </div>
              {serialized && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    <span className="text-sm font-bold">
                      سيريال القطعة البايظة
                    </span>
                    <textarea
                      name="serials"
                      dir="ltr"
                      rows={2}
                      className={serialBox}
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-sm font-bold">
                      سيريال القطعة الجديدة
                    </span>
                    <textarea
                      name="replacement_serials"
                      dir="ltr"
                      rows={2}
                      className={serialBox}
                    />
                  </label>
                </div>
              )}
              <label className="grid gap-1">
                <span className="text-sm font-bold">
                  لو مفيش بديل في المخزن، ترجّع الفلوس إزاي
                </span>
                <MethodSelect name="refund_method" defaultValue={method} />
              </label>
              <SubmitButton pendingText="جاري التسجيل…">
                بدّل القطعة
              </SubmitButton>
            </form>
          </li>
        );
      })}
    </ul>
  );
}

/** Returns and warranty claims already made on the invoice. */
export function AfterSaleHistory({
  lines,
  returns,
  claims,
}: {
  lines: InvoiceLine[];
  returns: ReturnEntry[];
  claims: WarrantyEntry[];
}) {
  if (!returns.length && !claims.length) return null;
  const names = new Map(lines.map((line) => [line.id, line.description]));
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">مرتجع وضمان</h2>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card shadow-sm">
        {returns.map((entry) => (
          <li key={entry.id} className="space-y-1 p-3 text-sm">
            <p className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">{returnLabel(entry.number)}</span>
              <span className="font-bold text-destructive">
                {`- ${formatMoney(entry.refund_amount)}`}
              </span>
            </p>
            {entry.sales_return_lines.map((line, index) => (
              <p key={index}>
                {`${names.get(Number(line.invoice_line_id)) ?? ""} × ${formatQuantity(line.quantity)} · ${conditionLabels[line.condition] ?? line.condition}`}
              </p>
            ))}
            <p className="text-muted-foreground">
              {`${formatDateTime(entry.created_at)} · ${entry.created_by_name} · ${paymentMethodLabels[entry.refund_method as keyof typeof paymentMethodLabels] ?? entry.refund_method}`}
              {entry.reason ? ` · ${entry.reason}` : ""}
            </p>
            <span className="flex gap-2">
              {entry.method_differs && (
                <Badge tone="accent">اترد بطريقة غير الدفع</Badge>
              )}
              {entry.late && <Badge tone="accent">بعد ١٤ يوم</Badge>}
            </span>
          </li>
        ))}
        {claims.map((entry) => (
          <li key={entry.id} className="space-y-1 p-3 text-sm">
            <p className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">{warrantyLabel(entry.number)}</span>
              {Number(entry.refund_amount) > 0 && (
                <span className="font-bold text-destructive">
                  {`- ${formatMoney(entry.refund_amount)}`}
                </span>
              )}
            </p>
            <p>
              {`${names.get(Number(entry.invoice_line_id)) ?? ""} × ${formatQuantity(entry.quantity)} · ${warrantyOutcomeLabels[entry.outcome] ?? entry.outcome}`}
            </p>
            <p className="text-muted-foreground">
              {`${formatDateTime(entry.created_at)} · ${entry.created_by_name} · ${entry.fault}`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
