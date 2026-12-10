"use client";

import { Plus, Save, Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { SuggestInput } from "@/components/suggest-input";
import { MoreDetails } from "@/components/more-details";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { fuzzyFilter } from "@/lib/search";
import type { FormState } from "@/modules/purchasing/actions";
import {
  cashSourceLabels,
  paymentMethodLabels,
  purchasingMessages,
} from "@/modules/purchasing/labels";
import { previewTotals } from "@/modules/purchasing/payload";
import type { PickerProduct } from "@/modules/purchasing/queries";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

type Row = {
  key: number;
  product_id?: string;
  search: string;
  newProduct: boolean;
  new_name: string;
  new_unit: string;
  unit_id: string;
  quantity: string;
  unit_price: string;
  line_discount: string;
  serials: string;
  expires_on: string;
  order_line_id?: number;
  orderLabel?: string;
};

export type OrderPrefill = {
  id: string;
  number: string;
  supplierId: string;
  lines: {
    orderLineId: number;
    productId: string;
    unitId: number;
    remaining: number;
    expectedPrice: number | null;
  }[];
};

const money = new Intl.NumberFormat("ar-EG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function Labeled({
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

function productLabel(product: PickerProduct) {
  return `${product.title} (${product.sku})`;
}

let nextKey = 1;
function emptyRow(): Row {
  return {
    key: nextKey++,
    search: "",
    newProduct: false,
    new_name: "",
    new_unit: "",
    unit_id: "",
    quantity: "",
    unit_price: "",
    line_discount: "",
    serials: "",
    expires_on: "",
  };
}

function Message({ state }: { state: FormState }) {
  if (!state?.status) return null;
  const message = purchasingMessages[state.status] ?? purchasingMessages.failed;
  return (
    <StatusMessage tone={message.tone} className="max-w-2xl">
      {message.text}
    </StatusMessage>
  );
}

/** Product lines shared by the purchase invoice and purchase order forms. */
function LineEditor({
  rows,
  setRows,
  products,
  units,
  mode,
}: {
  rows: Row[];
  setRows: (rows: Row[]) => void;
  products: PickerProduct[];
  units: { id: number; name: string }[];
  mode: "invoice" | "order";
}) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const update = (key: number, patch: Partial<Row>) =>
    setRows(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  return (
    <div className="grid gap-3">
      {rows.map((row, index) => {
        const product = row.product_id ? byId.get(row.product_id) : undefined;
        return (
          <fieldset
            key={row.key}
            className="grid gap-3 rounded-xl border border-border bg-background p-3 sm:grid-cols-6"
          >
            <legend className="px-1 text-sm font-bold text-muted-foreground">
              سطر {index + 1}
              {row.orderLabel ? ` — من أمر الشراء ${row.orderLabel}` : ""}
            </legend>
            {row.newProduct ? (
              <>
                <Labeled label="اسم الصنف الجديد" className="sm:col-span-3">
                  <Input
                    value={row.new_name}
                    maxLength={160}
                    onChange={(e) =>
                      update(row.key, { new_name: e.target.value })
                    }
                  />
                </Labeled>
                <Labeled label="الوحدة" className="sm:col-span-2">
                  <Select
                    value={row.new_unit}
                    onChange={(e) =>
                      update(row.key, { new_unit: e.target.value })
                    }
                  >
                    <option value="">اختار</option>
                    {units.map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {unit.name}
                      </option>
                    ))}
                  </Select>
                </Labeled>
              </>
            ) : (
              <>
                <Labeled
                  label="الصنف (اكتب الاسم أو الكود)"
                  className="sm:col-span-3"
                >
                  <SuggestInput
                    value={
                      product && !row.search
                        ? productLabel(product)
                        : row.search
                    }
                    disabled={Boolean(row.order_line_id)}
                    onValueChange={(text) =>
                      update(row.key, {
                        search: text,
                        product_id: undefined,
                        unit_id: "",
                      })
                    }
                    suggestions={
                      row.search.trim()
                        ? fuzzyFilter(
                            products,
                            row.search,
                            (p) => `${p.title} ${p.sku}`,
                          )
                            .slice(0, 8)
                            .map((p) => ({
                              key: p.id,
                              label: p.title,
                              hint: p.sku,
                            }))
                        : []
                    }
                    onPick={(choice) => {
                      const found = byId.get(choice.key);
                      update(row.key, {
                        search: "",
                        product_id: found?.id,
                        unit_id: found ? String(found.baseUnitId) : "",
                      });
                    }}
                  />
                </Labeled>
                <Labeled label="الوحدة" className="sm:col-span-2">
                  <Select
                    value={row.unit_id}
                    disabled={!product || Boolean(row.order_line_id)}
                    onChange={(e) =>
                      update(row.key, { unit_id: e.target.value })
                    }
                  >
                    {(product?.units ?? []).map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {unit.name}
                        {unit.factor !== 1 ? ` (${unit.factor})` : ""}
                      </option>
                    ))}
                  </Select>
                </Labeled>
              </>
            )}
            <div className="flex items-end">
              {!row.order_line_id && mode === "invoice" && (
                <button
                  type="button"
                  className={buttonClass("ghost", "min-h-9 text-sm")}
                  onClick={() =>
                    update(row.key, {
                      newProduct: !row.newProduct,
                      product_id: undefined,
                      search: "",
                    })
                  }
                >
                  {row.newProduct ? "صنف موجود" : "صنف جديد"}
                </button>
              )}
            </div>
            <Labeled label="الكمية" className="sm:col-span-2">
              <Input
                inputMode="decimal"
                value={row.quantity}
                onChange={(e) => update(row.key, { quantity: e.target.value })}
              />
            </Labeled>
            <Labeled
              label={
                mode === "invoice" ? "سعر الوحدة" : "السعر المتوقع (اختياري)"
              }
              className="sm:col-span-2"
            >
              <Input
                inputMode="decimal"
                value={row.unit_price}
                onChange={(e) =>
                  update(row.key, { unit_price: e.target.value })
                }
              />
            </Labeled>
            {mode === "invoice" && (
              <Labeled label="خصم" className="sm:col-span-1">
                <Input
                  inputMode="decimal"
                  value={row.line_discount}
                  onChange={(e) =>
                    update(row.key, { line_discount: e.target.value })
                  }
                />
              </Labeled>
            )}
            <div className="flex items-end">
              <button
                type="button"
                className={buttonClass("danger", "min-h-11")}
                onClick={() => setRows(rows.filter((r) => r.key !== row.key))}
                aria-label="حذف السطر"
              >
                <Trash2 aria-hidden />
              </button>
            </div>
            {mode === "invoice" && product?.serialized && (
              <Labeled
                label="السيريالات (واحد في كل سطر، بعدد الكمية)"
                className="sm:col-span-4"
              >
                <textarea
                  dir="ltr"
                  rows={3}
                  value={row.serials}
                  onChange={(e) => update(row.key, { serials: e.target.value })}
                  className="rounded-lg border border-input bg-background p-2 font-mono text-sm"
                />
              </Labeled>
            )}
            {mode === "invoice" && product?.tracksExpiry && (
              <Labeled label="تاريخ الصلاحية" className="sm:col-span-2">
                <Input
                  type="date"
                  value={row.expires_on}
                  onChange={(e) =>
                    update(row.key, { expires_on: e.target.value })
                  }
                />
              </Labeled>
            )}
          </fieldset>
        );
      })}
      <button
        type="button"
        className={buttonClass("secondary", "justify-self-start")}
        onClick={() => setRows([...rows, emptyRow()])}
      >
        <Plus aria-hidden />
        إضافة صنف
      </button>
    </div>
  );
}

function serializeRows(rows: Row[]) {
  return JSON.stringify(
    rows.map((row) => ({
      ...(row.newProduct
        ? {
            new_product: {
              name: row.new_name,
              base_unit_id: Number(row.new_unit),
            },
          }
        : { product_id: row.product_id }),
      unit_id: row.newProduct ? null : row.unit_id || null,
      quantity: row.quantity,
      unit_price: row.unit_price,
      line_discount: row.line_discount,
      order_line_id: row.order_line_id ?? null,
      serials: row.serials,
      expires_on: row.expires_on,
    })),
  );
}

export function PurchaseInvoiceForm({
  action,
  suppliers,
  products,
  units,
  order,
  today,
}: {
  action: Action;
  suppliers: {
    id: string;
    name: string;
    phone: string | null;
    credit: number;
  }[];
  products: PickerProduct[];
  units: { id: number; name: string }[];
  order?: OrderPrefill;
  today: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [key] = useState(() => crypto.randomUUID());
  const [supplierMode, setSupplierMode] = useState(
    order ? "existing" : suppliers.length ? "existing" : "new",
  );
  const [supplierId, setSupplierId] = useState(order?.supplierId ?? "");
  const [rows, setRows] = useState<Row[]>(() =>
    order
      ? order.lines.map((line) => ({
          ...emptyRow(),
          product_id: line.productId,
          unit_id: String(line.unitId),
          quantity: String(line.remaining),
          unit_price: line.expectedPrice ? String(line.expectedPrice) : "",
          order_line_id: line.orderLineId,
          orderLabel: order.number,
        }))
      : [emptyRow()],
  );
  const [discount, setDiscount] = useState("");
  const [transport, setTransport] = useState("");
  const [shipping, setShipping] = useState("");
  const [paid, setPaid] = useState("yes");
  const [method, setMethod] = useState("cash");
  const totals = previewTotals(rows, discount, transport, shipping);
  const credit =
    supplierMode === "existing"
      ? (suppliers.find((s) => s.id === supplierId)?.credit ?? 0)
      : 0;

  return (
    <form action={formAction} className="grid gap-6">
      <input type="hidden" name="key" value={key} />
      <input type="hidden" name="lines" value={serializeRows(rows)} />
      <input type="hidden" name="supplier_mode" value={supplierMode} />
      {order && <input type="hidden" name="order_id" value={order.id} />}
      <Message state={state} />

      <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:grid-cols-2">
        <h2 className="text-lg font-bold sm:col-span-2">المورد</h2>
        {!order && (
          <div className="flex flex-wrap gap-2 sm:col-span-2" role="radiogroup">
            {[
              ["existing", "مورد مسجل"],
              ["new", "مورد جديد (اسم وموبايل)"],
              ["label", "من غير مورد (كاش بس)"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={supplierMode === value}
                className={buttonClass(
                  supplierMode === value ? "primary" : "secondary",
                  "min-h-9 text-sm",
                )}
                onClick={() => {
                  setSupplierMode(value);
                  if (value === "label") setPaid("yes");
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {supplierMode === "existing" && (
          <Labeled label="المورد" className="sm:col-span-2">
            {order ? (
              <>
                <input type="hidden" name="supplier_id" value={supplierId} />
                <p className="font-bold">
                  {suppliers.find((s) => s.id === supplierId)?.name}
                </p>
              </>
            ) : (
              <Select
                name="supplier_id"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                required
              >
                <option value="">اختار المورد</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                    {supplier.phone ? ` — ${supplier.phone}` : ""}
                  </option>
                ))}
              </Select>
            )}
          </Labeled>
        )}
        {supplierMode === "new" && (
          <>
            <Labeled label="اسم المورد">
              <Input name="new_supplier_name" required maxLength={120} />
            </Labeled>
            <Labeled label="موبايل المورد">
              <Input
                name="new_supplier_phone"
                inputMode="tel"
                dir="ltr"
                required
              />
            </Labeled>
          </>
        )}
        {supplierMode === "label" && (
          <Labeled label="اسم البائع (اختياري)" className="sm:col-span-2">
            <Input name="supplier_label" maxLength={120} />
          </Labeled>
        )}
        <Labeled label="تاريخ الفاتورة">
          <Input
            name="invoice_date"
            type="date"
            defaultValue={today}
            max={today}
          />
        </Labeled>
      </section>

      <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h2 className="text-lg font-bold">الأصناف المستلمة</h2>
        <LineEditor
          rows={rows}
          setRows={setRows}
          products={products}
          units={units}
          mode="invoice"
        />
      </section>

      <dl className="grid gap-1 rounded-2xl border border-border bg-card p-4 text-sm shadow-sm sm:grid-cols-2">
        <dt className="text-muted-foreground">قيمة الأصناف</dt>
        <dd className="font-bold">{money.format(totals.items)} ج.م</dd>
        <dt className="font-bold">إجمالي الفاتورة للمورد</dt>
        <dd className="text-xl font-extrabold">
          {money.format(totals.total)} ج.م
        </dd>
      </dl>

      <MoreDetails title="خصم أو مصاريف نقل أو رقم فاتورة المورد؟">
        <div className="grid gap-4 sm:grid-cols-3">
          <Labeled label="خصم على الفاتورة كلها">
            <Input
              name="discount"
              inputMode="decimal"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
            />
          </Labeled>
          <Labeled label="مصاريف نقل">
            <Input
              name="transport_cost"
              inputMode="decimal"
              value={transport}
              onChange={(e) => setTransport(e.target.value)}
            />
          </Labeled>
          <Labeled label="مصاريف شحن">
            <Input
              name="shipping_cost"
              inputMode="decimal"
              value={shipping}
              onChange={(e) => setShipping(e.target.value)}
            />
          </Labeled>
          <Labeled label="النقل والشحن يتحسبوا إزاي؟" className="sm:col-span-3">
            <Select name="freight_treatment" defaultValue="inventory">
              <option value="inventory">
                يتوزعوا على تكلفة الأصناف (تكلفة الصنف تزيد)
              </option>
              <option value="expense">مصروف منفصل (تكلفة الصنف متتغيرش)</option>
            </Select>
          </Labeled>
          <Labeled label="رقم فاتورة المورد">
            <Input name="supplier_invoice_number" maxLength={60} dir="ltr" />
          </Labeled>
          <Labeled label="ملاحظات" className="sm:col-span-2">
            <Input name="note" maxLength={500} />
          </Labeled>
        </div>
      </MoreDetails>

      <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:grid-cols-2">
        <h2 className="text-lg font-bold sm:col-span-2">الدفع</h2>
        <div className="flex flex-wrap gap-2 sm:col-span-2" role="radiogroup">
          {[
            ["yes", "مدفوعة بالكامل دلوقتي"],
            ["no", "آجل (هتتدفع كلها بعدين)"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={paid === value}
              disabled={value === "no" && supplierMode === "label"}
              className={buttonClass(
                paid === value ? "primary" : "secondary",
                "min-h-9 text-sm",
              )}
              onClick={() => setPaid(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <input type="hidden" name="paid" value={paid} />
        {paid === "yes" && (
          <PaymentFields
            method={method}
            setMethod={setMethod}
            credit={credit}
          />
        )}
      </section>

      <SubmitButton pendingText="جاري التسجيل…" className="justify-self-start">
        <Save aria-hidden />
        تسجيل الفاتورة واستلام البضاعة
      </SubmitButton>
    </form>
  );
}

/** Method, cash source and supplier credit; used by the invoice and pay forms. */
export function PaymentFields({
  method,
  setMethod,
  credit,
}: {
  method: string;
  setMethod: (value: string) => void;
  credit: number;
}) {
  return (
    <>
      <Labeled label="طريقة الدفع">
        <Select
          name="method"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
        >
          {Object.entries(paymentMethodLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Labeled>
      {method === "cash" ? (
        <Labeled label="الفلوس جاية منين؟">
          <Select name="cash_source" defaultValue="drawer">
            {Object.entries(cashSourceLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Labeled>
      ) : (
        <Labeled label="رقم العملية (اختياري)">
          <Input name="reference" maxLength={80} dir="ltr" />
        </Labeled>
      )}
      {credit > 0 && (
        <Labeled
          label={`استخدم من رصيد المورد الدائن (متاح ${money.format(credit)} ج.م)`}
          className="sm:col-span-2"
        >
          <Input name="credit_used" inputMode="decimal" placeholder="0" />
        </Labeled>
      )}
    </>
  );
}

/** Stand-alone payment block for paying an unpaid invoice later. */
export function PayInvoiceFields({ credit }: { credit: number }) {
  const [method, setMethod] = useState("cash");
  return (
    <PaymentFields method={method} setMethod={setMethod} credit={credit} />
  );
}

export function PurchaseOrderForm({
  action,
  suppliers,
  products,
}: {
  action: Action;
  suppliers: { id: string; name: string }[];
  products: PickerProduct[];
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [key] = useState(() => crypto.randomUUID());
  const [rows, setRows] = useState<Row[]>(() => [emptyRow()]);
  return (
    <form action={formAction} className="grid gap-6">
      <input type="hidden" name="key" value={key} />
      <input type="hidden" name="lines" value={serializeRows(rows)} />
      <Message state={state} />
      <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:grid-cols-2">
        <Labeled label="المورد">
          <Select name="supplier_id" required defaultValue="">
            <option value="">اختار المورد</option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
              </option>
            ))}
          </Select>
        </Labeled>
        <Labeled label="ملاحظات (اختياري)">
          <Input name="note" maxLength={500} />
        </Labeled>
      </section>
      <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h2 className="text-lg font-bold">الأصناف المطلوبة</h2>
        <LineEditor
          rows={rows}
          setRows={setRows}
          products={products}
          units={[]}
          mode="order"
        />
      </section>
      <SubmitButton className="justify-self-start">
        <Save aria-hidden />
        حفظ أمر الشراء
      </SubmitButton>
    </form>
  );
}
