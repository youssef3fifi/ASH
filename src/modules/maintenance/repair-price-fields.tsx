"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/modules/inventory/labels";
import { normalizeDigits } from "@/modules/inventory/parse";

function amount(text: string) {
  const value = Number(normalizeDigits(text));
  return Number.isFinite(value) ? value : 0;
}

/**
 * Labour and inspection for a repair, with the running total beside what the
 * customer was told. Customer approval is asked for only once the total goes
 * above that price; the database then records the total as the new price.
 */
export function RepairPriceFields({
  quoted,
  labor,
  inspection,
  partsTotal,
}: {
  quoted: number | null;
  labor: number;
  inspection: number;
  partsTotal: number;
}) {
  const [laborText, setLabor] = useState(String(labor));
  const [inspectionText, setInspection] = useState(String(inspection));
  const total = amount(laborText) + amount(inspectionText) + partsTotal;
  const over = quoted !== null && total > quoted;

  const row = "flex items-center justify-between gap-3";
  return (
    <div className="space-y-3">
      <div className={row}>
        <span className="font-bold">المصنعية</span>
        <Input
          name="labor_charge"
          inputMode="decimal"
          value={laborText}
          onChange={(event) => setLabor(event.target.value)}
          className="max-w-36 text-end"
          dir="ltr"
        />
      </div>
      <div className={row}>
        <span className="font-bold">الكشف</span>
        <Input
          name="inspection_charge"
          inputMode="decimal"
          value={inspectionText}
          onChange={(event) => setInspection(event.target.value)}
          className="max-w-36 text-end"
          dir="ltr"
        />
      </div>
      <div className={row}>
        <span className="font-bold">القطع</span>
        <span className="font-semibold">{formatMoney(partsTotal)}</span>
      </div>
      <div className={`${row} border-t border-border pt-3 text-lg`}>
        <span className="font-extrabold">الإجمالي</span>
        <span
          className={over ? "font-extrabold text-amber-700" : "font-extrabold"}
        >
          {formatMoney(total)}
        </span>
      </div>
      {quoted === null ? (
        <label className="grid gap-1">
          <span className="font-bold">السعر اللي اتقال للعميل (اختياري)</span>
          <Input name="quoted_price" inputMode="decimal" />
        </label>
      ) : (
        <p className="text-sm text-muted-foreground">
          السعر اللي اتقال للعميل: {formatMoney(quoted)}
        </p>
      )}
      {over && (
        <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-3">
          <p className="font-bold text-amber-800">
            الإجمالي ({formatMoney(total)}) أكتر من السعر اللي اتقال للعميل (
            {formatMoney(quoted)}). لازم العميل يوافق على الزيادة.
          </p>
          <label className="flex min-h-11 items-center gap-2 font-bold">
            <input
              type="checkbox"
              name="customer_agreed"
              required
              className="size-5"
            />
            العميل وافق على {formatMoney(total)}
          </label>
          <label className="grid gap-1">
            <span className="font-bold">كلمته إزاي؟</span>
            <Input
              name="note"
              maxLength={500}
              required
              placeholder="مثال: كلمته في التليفون"
            />
          </label>
        </div>
      )}
    </div>
  );
}
