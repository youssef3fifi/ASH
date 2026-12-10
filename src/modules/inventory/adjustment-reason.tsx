"use client";

import { useState } from "react";
import { Input, Select } from "@/components/ui/input";
import { adjustmentReasonLabels } from "@/modules/inventory/labels";

/** Reason list for a manual adjustment; «أخرى» opens a box to type the reason. */
export function AdjustmentReason() {
  const [reason, setReason] = useState(Object.keys(adjustmentReasonLabels)[0]);
  return (
    <>
      <label className="grid gap-1.5">
        <span className="text-sm font-bold">السبب</span>
        <Select
          name="reason"
          className="min-h-12 w-full"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        >
          {Object.entries(adjustmentReasonLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </label>
      {reason === "other" && (
        <label className="grid gap-1.5">
          <span className="text-sm font-bold">اكتب السبب</span>
          <Input
            name="other_reason"
            maxLength={200}
            placeholder="مثال: هدية لعميل"
            required
            autoFocus
          />
        </label>
      )}
    </>
  );
}
