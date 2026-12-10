// Input parsing shared by the inventory forms and the Excel import.

const arabicDigits = /[٠-٩۰-۹]/g;

/** Converts Arabic-Indic digits and separators so «١٢٫٥» reads as 12.5. */
export function normalizeDigits(value: string) {
  return value
    .replace(arabicDigits, (digit) => String((digit.charCodeAt(0) & 0xf) % 10))
    .replace(/[٫]/g, ".")
    .replace(/[٬,،\s]/g, "");
}

/** A positive or zero amount with at most `decimals` decimal places. */
export function parseAmount(
  input: FormDataEntryValue | string | number | null | undefined,
  { decimals = 2, allowZero = false, max = 999_999_999 } = {},
) {
  if (input === null || input === undefined) return null;
  const text =
    typeof input === "number"
      ? String(input)
      : typeof input === "string"
        ? normalizeDigits(input)
        : "";
  if (!text) return null;
  // Whole numbers only when decimals is 0 (a `{1,0}` quantifier is a SyntaxError).
  const fraction = decimals > 0 ? `(\\.\\d{1,${decimals}})?` : "";
  if (!new RegExp(`^\\d+${fraction}$`).test(text)) return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value > max) return null;
  if (value === 0 && !allowZero) return null;
  return value;
}

export function optionalText(
  input: FormDataEntryValue | null | undefined,
  maxLength: number,
) {
  if (typeof input !== "string") return null;
  const text = input.replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.length > maxLength ? undefined : text;
}

const uuidPattern =
  /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value);
}

export function smallId(input: FormDataEntryValue | null | undefined) {
  if (typeof input !== "string" || !/^\d{1,5}$/.test(input)) return null;
  const value = Number(input);
  return value > 0 && value < 32768 ? value : null;
}

/** Serial numbers typed one per line or separated by commas. */
export function parseSerials(input: FormDataEntryValue | null | undefined) {
  if (typeof input !== "string") return [];
  return input
    .split(/[\n,،]+/)
    .map((serial) => serial.trim())
    .filter(Boolean);
}

/** Reads the `ASH:code` the database raises into a stable code. */
export function databaseErrorCode(error: { message?: string } | null) {
  const match = /ASH:([a-z_]+)/.exec(error?.message ?? "");
  return match?.[1] ?? "failed";
}
