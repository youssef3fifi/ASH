"use client";

import { LoaderCircle, Plus, Search, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { MoreDetails } from "@/components/more-details";
import { buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { formatMoney } from "@/modules/inventory/labels";
import { parseAmount } from "@/modules/inventory/parse";
import { findProducts } from "@/modules/sales/actions";
import { serialsOnOtherLines, type PosProduct } from "@/modules/sales/cart";
import { SerialPicker, splitSerials } from "@/modules/sales/serial-picker";
import { paymentMethodLabels } from "@/modules/sales/labels";
import { finalizeBill } from "./actions";
import { maintenanceMessage } from "./labels";
import { needsCustomerApproval, previewBill } from "./rules";

export type BillPart = {
  id: string;
  name: string;
  consumed: number;
  unitPrice: number | null;
};

type ProductLine = {
  key: string;
  product: PosProduct;
  quantity: string;
  price: string;
  serials: string;
};

const otherMethods = ["card", "instapay", "wallet", "bank_transfer"] as const;

function value(text: string) {
  return text.trim() === "" ? 0 : parseAmount(text, { allowZero: true });
}

export function BillForm({
  jobId,
  labor,
  inspection,
  quoted,
  parts,
  deposits,
  retailListId,
  canSellProducts,
}: {
  jobId: string;
  labor: number;
  inspection: number;
  quoted: number | null;
  parts: BillPart[];
  deposits: number;
  retailListId: number | null;
  canSellProducts: boolean;
}) {
  const router = useRouter();
  const [operationKey] = useState(() => crypto.randomUUID());
  const [laborText, setLabor] = useState(String(labor));
  const [inspectionText, setInspection] = useState(String(inspection));
  const [discountText, setDiscount] = useState("");
  const [partPrices, setPartPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      parts.map((part) => [part.id, String(part.unitPrice ?? "")]),
    ),
  );
  const [lines, setLines] = useState<ProductLine[]>([]);
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<PosProduct[]>([]);
  const [cash, setCash] = useState("");
  const [otherMethod, setOtherMethod] =
    useState<(typeof otherMethods)[number]>("instapay");
  const [otherAmount, setOtherAmount] = useState("");
  const [reference, setReference] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [approvalNote, setApprovalNote] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<string>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!canSellProducts) return;
    const handle = setTimeout(async () => {
      if (term.trim().length < 2) return setResults([]);
      const found = await findProducts(term);
      setResults(Array.isArray(found) ? found.slice(0, 8) : []);
    }, 250);
    return () => clearTimeout(handle);
  }, [term, canSellProducts]);

  const numbers = useMemo(() => {
    const laborValue = value(laborText);
    const inspectionValue = value(inspectionText);
    const discount = value(discountText);
    const partAmounts = parts.map((part) => {
      const price = value(partPrices[part.id] ?? "");
      return price === null
        ? null
        : Math.round(price * part.consumed * 100) / 100;
    });
    const productAmounts = lines.map((line) => {
      const quantity = parseAmount(line.quantity);
      const price = value(line.price);
      return quantity === null || price === null
        ? null
        : Math.round(quantity * price * 100) / 100;
    });
    const cashValue = value(cash);
    const otherValue = value(otherAmount);
    const invalid =
      laborValue === null ||
      inspectionValue === null ||
      discount === null ||
      partAmounts.includes(null) ||
      productAmounts.includes(null) ||
      cashValue === null ||
      otherValue === null;
    if (invalid) return null;
    const repairGross =
      (laborValue as number) +
      (inspectionValue as number) +
      (partAmounts as number[]).reduce((sum, amount) => sum + amount, 0);
    return {
      repairGross,
      discount: discount as number,
      preview: previewBill({
        products: productAmounts as number[],
        repairGross,
        discount: discount as number,
        deposits,
        payments: [
          { method: "cash", amount: cashValue as number },
          { method: otherMethod, amount: otherValue as number },
        ],
      }),
    };
  }, [
    laborText,
    inspectionText,
    discountText,
    partPrices,
    parts,
    lines,
    cash,
    otherAmount,
    otherMethod,
    deposits,
  ]);

  const approval =
    numbers !== null &&
    needsCustomerApproval(numbers.preview.repairTotal, quoted);

  function addProduct(product: PosProduct) {
    const price =
      retailListId !== null ? product.prices[String(retailListId)] : undefined;
    setLines((current) => {
      // Same item again: one more on its line (a scanned serial joins it);
      // the picker adds the next serial no other line holds.
      const same = current.findIndex((line) => line.product.id === product.id);
      if (same >= 0) {
        const line = current[same];
        const serial = product.scanned_serial;
        const held = splitSerials(line.serials);
        if (
          serial &&
          held.some((entry) => entry.toUpperCase() === serial.toUpperCase())
        )
          return current;
        const change = serial
          ? {
              serials: [serial, ...held].join("\n"),
              quantity: String(held.length + 1),
            }
          : { quantity: String((Number(line.quantity) || 0) + 1) };
        return current.map((entry, index) =>
          index === same ? { ...entry, ...change } : entry,
        );
      }
      return [
        ...current,
        {
          key: crypto.randomUUID(),
          product,
          quantity: "1",
          price: price === undefined || price === null ? "" : String(price),
          serials: product.scanned_serial ?? "",
        },
      ];
    });
    setTerm("");
    setResults([]);
  }

  function updateLine(key: string, change: Partial<ProductLine>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...change } : line)),
    );
  }

  async function submit() {
    if (!numbers) return setStatus("invalid");
    if (numbers.preview.problem) return setStatus(numbers.preview.problem);
    if (approval && (!agreed || !approvalNote.trim()))
      return setStatus("needs_customer_approval");
    setPending(true);
    setStatus(undefined);
    try {
      const result = await finalizeBill(
        jobId,
        {
          labor_charge: laborText || "0",
          inspection_charge: inspectionText || "0",
          discount: discountText || "0",
          parts: parts.map((part) => ({
            part_id: part.id,
            unit_price: partPrices[part.id] || "0",
          })),
          products: lines.map((line) => ({
            product_id: line.product.id,
            unit_id: null,
            quantity: line.quantity,
            unit_price: line.price,
            serials: splitSerials(line.serials),
          })),
          payments: [
            { method: "cash", amount: cash || "0" },
            { method: otherMethod, amount: otherAmount || "0", reference },
          ],
          customer_agreed: agreed,
          approval_note: approvalNote,
          note,
        },
        operationKey,
      );
      if (result.ok) {
        router.push(
          `/workspace/maintenance/invoices/${result.id}?status=invoiced`,
        );
        return;
      }
      setStatus(result.status);
    } catch {
      setStatus("offline");
    }
    setPending(false);
  }

  const message = maintenanceMessage(status);
  const preview = numbers?.preview;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-4">
        <section className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h2 className="text-lg font-bold">الصيانة</h2>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1">
              <span className="font-bold">الكشف</span>
              <Input
                inputMode="decimal"
                value={inspectionText}
                onChange={(event) => setInspection(event.target.value)}
              />
            </label>
            <label className="grid gap-1">
              <span className="font-bold">المصنعية</span>
              <Input
                inputMode="decimal"
                value={laborText}
                onChange={(event) => setLabor(event.target.value)}
              />
            </label>
          </div>
          {parts.length > 0 && (
            <ul className="divide-y divide-border">
              {parts.map((part) => (
                <li
                  key={part.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <span>
                    {part.name} × {part.consumed}
                  </span>
                  <Input
                    aria-label={`سعر ${part.name}`}
                    inputMode="decimal"
                    className="w-28"
                    value={partPrices[part.id] ?? ""}
                    onChange={(event) =>
                      setPartPrices((current) => ({
                        ...current,
                        [part.id]: event.target.value,
                      }))
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          <MoreDetails title="خصم على الصيانة">
            <Input
              aria-label="الخصم"
              inputMode="decimal"
              value={discountText}
              onChange={(event) => setDiscount(event.target.value)}
            />
          </MoreDetails>
        </section>

        {canSellProducts && (
          <section className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
            <h2 className="text-lg font-bold">أصناف مع الفاتورة</h2>
            <p className="text-sm text-muted-foreground">
              الأصناف لازم تتدفع كاملة. الآجل على الصيانة بس.
            </p>
            <div className="relative">
              <Search
                aria-hidden
                className="absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder="ابحث بالاسم أو الباركود"
                aria-label="بحث عن صنف"
                className="ps-10"
              />
            </div>
            {results.length > 0 && (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {results.map((product) => (
                  <li key={product.id}>
                    <button
                      type="button"
                      onClick={() => addProduct(product)}
                      className="flex min-h-12 w-full items-center justify-between gap-2 px-3 text-start hover:bg-surface"
                    >
                      <span className="font-bold">{product.name}</span>
                      <Plus aria-hidden className="size-4 text-primary" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {lines.map((line, index) => (
              <div
                key={line.key}
                className="space-y-2 rounded-xl border border-border p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">{line.product.name}</span>
                  <button
                    type="button"
                    aria-label="شيل الصنف"
                    onClick={() =>
                      setLines((current) =>
                        current.filter((entry) => entry.key !== line.key),
                      )
                    }
                    className={buttonClass("ghost", "min-h-9 px-2")}
                  >
                    <Trash2 aria-hidden />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="grid gap-1 text-sm">
                    الكمية
                    <Input
                      inputMode="decimal"
                      value={line.quantity}
                      onChange={(event) =>
                        updateLine(line.key, { quantity: event.target.value })
                      }
                    />
                  </label>
                  <label className="grid gap-1 text-sm">
                    السعر
                    <Input
                      inputMode="decimal"
                      value={line.price}
                      onChange={(event) =>
                        updateLine(line.key, { price: event.target.value })
                      }
                    />
                  </label>
                </div>
                {line.product.serialized && (
                  <SerialPicker
                    productId={line.product.id}
                    count={Number(line.quantity) || 0}
                    value={splitSerials(line.serials)}
                    blocked={serialsOnOtherLines(
                      lines,
                      line.key,
                      line.product.id,
                    )}
                    claimed={serialsOnOtherLines(
                      lines.slice(0, index),
                      line.key,
                      line.product.id,
                    )}
                    onChange={(serials) =>
                      updateLine(line.key, { serials: serials.join("\n") })
                    }
                    onCountChange={(count) =>
                      updateLine(line.key, {
                        quantity: String(Math.max(count, 1)),
                      })
                    }
                  />
                )}
              </div>
            ))}
          </section>
        )}
      </div>

      <aside className="space-y-3">
        <section className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between">
              <dt>الصيانة</dt>
              <dd>{preview ? formatMoney(preview.repairTotal) : "—"}</dd>
            </div>
            {preview && preview.productsTotal > 0 && (
              <div className="flex justify-between">
                <dt>الأصناف</dt>
                <dd>{formatMoney(preview.productsTotal)}</dd>
              </div>
            )}
            {deposits > 0 && (
              <div className="flex justify-between">
                <dt>العربون</dt>
                <dd>- {formatMoney(deposits)}</dd>
              </div>
            )}
            <div className="flex justify-between text-lg font-extrabold">
              <dt>المطلوب دلوقتي</dt>
              <dd className="text-primary">
                {preview ? formatMoney(preview.dueNow) : "—"}
              </dd>
            </div>
          </dl>
          <label className="grid gap-1">
            <span className="font-bold">كاش</span>
            <Input
              inputMode="decimal"
              value={cash}
              onChange={(event) => setCash(event.target.value)}
            />
          </label>
          <MoreDetails title="دفع بطريقة تانية">
            <div className="space-y-2">
              <Select
                aria-label="طريقة الدفع"
                value={otherMethod}
                onChange={(event) =>
                  setOtherMethod(
                    event.target.value as (typeof otherMethods)[number],
                  )
                }
                className="w-full"
              >
                {otherMethods.map((method) => (
                  <option key={method} value={method}>
                    {paymentMethodLabels[method]}
                  </option>
                ))}
              </Select>
              <Input
                aria-label="المبلغ"
                inputMode="decimal"
                value={otherAmount}
                onChange={(event) => setOtherAmount(event.target.value)}
              />
              <Input
                aria-label="رقم العملية"
                placeholder="رقم العملية"
                dir="ltr"
                maxLength={80}
                value={reference}
                onChange={(event) => setReference(event.target.value)}
              />
            </div>
          </MoreDetails>
          {preview && (
            <dl className="space-y-1 text-sm">
              {preview.change > 0 && (
                <div className="flex justify-between">
                  <dt>الباقي للعميل</dt>
                  <dd>{formatMoney(preview.change)}</dd>
                </div>
              )}
              {preview.balance > 0 && (
                <div className="flex justify-between font-bold text-destructive">
                  <dt>هيفضل على العميل</dt>
                  <dd>{formatMoney(preview.balance)}</dd>
                </div>
              )}
            </dl>
          )}
          {approval && (
            <div className="space-y-2 rounded-xl border border-accent/40 bg-accent-soft p-3">
              <p className="text-sm font-bold">
                الصيانة أعلى من اللي اتقال للعميل ({formatMoney(quoted)}).
              </p>
              <label className="flex min-h-11 items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(event) => setAgreed(event.target.checked)}
                  className="size-5"
                />
                العميل وافق
              </label>
              <Input
                aria-label="ملاحظة الموافقة"
                placeholder="مين كلمه وإزاي"
                maxLength={500}
                value={approvalNote}
                onChange={(event) => setApprovalNote(event.target.value)}
              />
            </div>
          )}
          <MoreDetails title="ملاحظة على الفاتورة">
            <Input
              aria-label="ملاحظة"
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </MoreDetails>
          {message && (
            <StatusMessage tone={message.tone}>{message.text}</StatusMessage>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={submit}
            className={buttonClass("primary", "w-full")}
          >
            {pending ? (
              <>
                <LoaderCircle aria-hidden className="animate-spin" />
                جاري الحفظ…
              </>
            ) : (
              "تأكيد الفاتورة"
            )}
          </button>
        </section>
      </aside>
    </div>
  );
}
