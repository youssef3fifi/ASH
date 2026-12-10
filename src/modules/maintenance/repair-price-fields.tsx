"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/modules/inventory/labels";
import { normalizeDigits } from "@/modules/inventory/parse";

function amount(text: string) {
  const value = Number(normalizeDigits(text));
  return Number.isFinite(value) ? value : 0;
}

/** Labour, inspection and parts of a repair, with the total as you type. */
export function RepairPriceFields({
  labor,
  inspection,
  partsTotal,
}: {
  labor: number;
  inspection: number;
  partsTotal: number;
}) {
  const [laborText, setLabor] = useState(String(labor));
  const [inspectionText, setInspection] = useState(String(inspection));
  const total = amount(laborText) + amount(inspectionText) + partsTotal;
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
        <span className="font-extrabold">{formatMoney(total)}</span>
      </div>
    </div>
  );
}
