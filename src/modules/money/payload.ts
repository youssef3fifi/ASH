// Pure parsing for the Phase 7 forms. The database checks everything again.

import {
  isUuid,
  normalizeDigits,
  parseAmount,
  parseSerials,
} from "../inventory/parse";

export const payTypes = ["salary", "commission", "salary_commission"] as const;
export type PayType = (typeof payTypes)[number];

export type ReturnLineInput = {
  lineId: string;
  quantity: string;
  condition: string;
  serials: string;
};

export type ReturnLine = {
  line_id: number;
  quantity: number;
  condition: "good" | "damaged";
  serials: string[];
};

function lineId(value: string) {
  return /^\d{1,15}$/.test(value) ? Number(value) : null;
}

/**
 * The lines the employee chose to return. Empty quantities are skipped; any
 * malformed line makes the whole form invalid.
 */
export function parseReturnLines(
  inputs: ReturnLineInput[],
): { ok: true; lines: ReturnLine[] } | { ok: false; status: string } {
  const lines: ReturnLine[] = [];
  for (const input of inputs) {
    if (!normalizeDigits(input.quantity)) continue;
    const id = lineId(input.lineId);
    const quantity = parseAmount(input.quantity);
    if (id === null || quantity === null)
      return { ok: false, status: "invalid_quantity" };
    if (input.condition !== "good" && input.condition !== "damaged")
      return { ok: false, status: "invalid" };
    lines.push({
      line_id: id,
      quantity,
      condition: input.condition,
      serials: parseSerials(input.serials),
    });
  }
  if (!lines.length) return { ok: false, status: "nothing_selected" };
  return { ok: true, lines };
}

export type SplitShare = { technician_id: string; percent: number };

/** Technician shares of a repair commission; they must add up to 100. */
export function parseSplit(
  inputs: { technicianId: string; percent: string }[],
): { ok: true; shares: SplitShare[] } | { ok: false; status: string } {
  const shares: SplitShare[] = [];
  const seen = new Set<string>();
  for (const input of inputs) {
    if (!input.technicianId && !normalizeDigits(input.percent)) continue;
    if (!isUuid(input.technicianId))
      return { ok: false, status: "invalid_technician" };
    const percent = parseAmount(input.percent, { max: 100 });
    if (percent === null || seen.has(input.technicianId))
      return { ok: false, status: "invalid_split" };
    seen.add(input.technicianId);
    shares.push({ technician_id: input.technicianId, percent });
  }
  const total = shares.reduce((sum, share) => sum + share.percent * 100, 0);
  if (shares.length && Math.round(total) !== 10_000)
    return { ok: false, status: "invalid_split" };
  return { ok: true, shares };
}

export type PlanPayload = {
  pay_type: PayType;
  commission_percent: number;
  salary: number | null;
  note: string | null;
};

/** An employee's pay plan: salary only, commission only, or both. */
export function parsePlan(input: {
  payType: string;
  percent: string;
  salary: string;
  note: string | null;
}): { ok: true; plan: PlanPayload } | { ok: false; status: string } {
  if (!(payTypes as readonly string[]).includes(input.payType))
    return { ok: false, status: "invalid" };
  const payType = input.payType as PayType;
  let percent = 0;
  if (payType !== "salary") {
    const parsed = parseAmount(input.percent, { max: 100 });
    if (parsed === null) return { ok: false, status: "invalid_percent" };
    percent = parsed;
  }
  let salary: number | null = null;
  if (payType !== "commission" && normalizeDigits(input.salary)) {
    salary = parseAmount(input.salary, { allowZero: true });
    if (salary === null) return { ok: false, status: "invalid_amount" };
  }
  return {
    ok: true,
    plan: {
      pay_type: payType,
      commission_percent: percent,
      salary,
      note: input.note,
    },
  };
}

/** Warranty days: a whole number from 0 to 3650. Empty means "none set". */
export function parseDays(input: string): number | null | undefined {
  const text = normalizeDigits(input);
  if (!text) return null;
  if (!/^\d{1,4}$/.test(text)) return undefined;
  const days = Number(text);
  return days <= 3650 ? days : undefined;
}

/** A calendar date typed as YYYY-MM-DD, or null when empty. */
export function parseDate(input: string): string | null | undefined {
  const text = input.trim();
  if (!text) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return undefined;
  const date = new Date(`${text}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== text
    ? undefined
    : text;
}

/** Whole calendar days from `from` to `to`, both YYYY-MM-DD. */
export function daysBetween(from: string, to: string) {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );
}

/** The cashier may return within 14 days; later needs sales.return_late. */
export const RETURN_WINDOW_DAYS = 14;
