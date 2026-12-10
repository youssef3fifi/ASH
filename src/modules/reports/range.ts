import { cairoBusinessDate } from "@/lib/business-date";

// Report periods are whole Cairo days, sent to the database as dates. The
// database turns a day into its Cairo midnight-to-midnight window.

export const rangePresets = [
  "today",
  "yesterday",
  "week",
  "month",
  "custom",
] as const;
export type RangePreset = (typeof rangePresets)[number];

export const rangePresetLabels: Record<RangePreset, string> = {
  today: "النهارده",
  yesterday: "امبارح",
  week: "الأسبوع ده",
  month: "الشهر ده",
  custom: "فترة تانية",
};

export type DateRange = {
  preset: RangePreset;
  from: string;
  to: string;
  /** The custom dates were missing or wrong, so the range fell back to today. */
  invalid: boolean;
};

/** The database refuses longer ranges (ash_private.check_range). */
export const MAX_RANGE_DAYS = 1100;

const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/;

function toUtc(date: string) {
  const match = isoDate.exec(date);
  if (!match) return null;
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];
  const value = Date.UTC(year, month - 1, day);
  const check = new Date(value);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  )
    return null;
  return value;
}

/** A calendar date string, or null when it is not a real `YYYY-MM-DD` day. */
export function parseDay(value: unknown) {
  return typeof value === "string" && toUtc(value) !== null ? value : null;
}

export function addDays(date: string, days: number) {
  const value = toUtc(date);
  if (value === null) throw new Error("Invalid date");
  return new Date(value + days * 86_400_000).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string) {
  const start = toUtc(from);
  const end = toUtc(to);
  if (start === null || end === null) throw new Error("Invalid date");
  return Math.round((end - start) / 86_400_000);
}

/** The Egyptian week starts on Saturday. */
export function weekStart(date: string) {
  const value = toUtc(date);
  if (value === null) throw new Error("Invalid date");
  const weekday = new Date(value).getUTCDay(); // 0 Sunday … 6 Saturday
  return addDays(date, -((weekday + 1) % 7));
}

export function monthStart(date: string) {
  return `${date.slice(0, 8)}01`;
}

/**
 * The period a page asks for in `?range=&from=&to=`. Unknown presets mean
 * today; a custom range that is not two real days in order, or is longer than
 * the database accepts, falls back to today and says so.
 */
export function resolveRange(
  params: { range?: string; from?: string; to?: string },
  now = new Date(),
): DateRange {
  const today = cairoBusinessDate(now);
  const preset = (rangePresets as readonly string[]).includes(
    params.range ?? "",
  )
    ? (params.range as RangePreset)
    : params.from || params.to
      ? "custom"
      : "today";
  switch (preset) {
    case "yesterday": {
      const day = addDays(today, -1);
      return { preset, from: day, to: day, invalid: false };
    }
    case "week":
      return { preset, from: weekStart(today), to: today, invalid: false };
    case "month":
      return { preset, from: monthStart(today), to: today, invalid: false };
    case "custom": {
      const from = parseDay(params.from);
      const to = parseDay(params.to) ?? from;
      if (
        !from ||
        !to ||
        daysBetween(from, to) < 0 ||
        daysBetween(from, to) > MAX_RANGE_DAYS
      )
        return { preset, from: today, to: today, invalid: true };
      return { preset, from, to, invalid: false };
    }
    default:
      return { preset: "today", from: today, to: today, invalid: false };
  }
}

/** The query string that keeps a range, for links and exports. */
export function rangeQuery(range: Pick<DateRange, "preset" | "from" | "to">) {
  return range.preset === "custom"
    ? `range=custom&from=${range.from}&to=${range.to}`
    : `range=${range.preset}`;
}

const dayFormat = new Intl.DateTimeFormat("ar-EG", {
  timeZone: "UTC",
  dateStyle: "medium",
});

/** «١٥ يناير ٢٠٢٧» for a calendar day. */
export function formatDay(date: string | null | undefined) {
  const value = date ? toUtc(date.slice(0, 10)) : null;
  return value === null ? "—" : dayFormat.format(new Date(value));
}

export function rangeLabel(range: Pick<DateRange, "from" | "to">) {
  return range.from === range.to
    ? formatDay(range.from)
    : `من ${formatDay(range.from)} إلى ${formatDay(range.to)}`;
}
