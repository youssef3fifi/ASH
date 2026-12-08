// Validates the purchase lines the invoice and order forms submit as JSON.
// The database recomputes every amount; this only rejects malformed input
// early and builds the command payload.

import { isUuid, parseAmount, parseSerials } from "../inventory/parse";

export type DraftLine = {
  product_id?: string;
  new_product?: { name: string; base_unit_id: number };
  unit_id?: number;
  quantity: string;
  unit_price?: string;
  line_discount?: string;
  order_line_id?: number;
  serials?: string;
  expires_on?: string;
};

export type PurchaseLine = {
  product_id?: string;
  product?: { name: string; base_unit_id: number };
  unit_id: number | null;
  quantity: number;
  unit_price: number;
  line_discount: number;
  order_line_id: number | null;
  serials: string[];
  expires_on: string | null;
};

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function positiveInt(value: unknown, max = 2_147_483_647) {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value > 0 &&
    value <= max
    ? value
    : null;
}

/** Parses one submitted line, or returns null when it is malformed. */
export function parsePurchaseLine(raw: unknown): PurchaseLine | null {
  if (!raw || typeof raw !== "object") return null;
  const line = raw as Record<string, unknown>;
  const quantity = parseAmount(line.quantity as string);
  const price =
    line.unit_price === undefined || line.unit_price === ""
      ? 0
      : parseAmount(line.unit_price as string, { allowZero: true });
  const discount =
    line.line_discount === undefined || line.line_discount === ""
      ? 0
      : parseAmount(line.line_discount as string, { allowZero: true });
  if (quantity === null || price === null || discount === null) return null;

  const unit =
    line.unit_id === undefined || line.unit_id === null || line.unit_id === ""
      ? null
      : positiveInt(Number(line.unit_id), 32767);
  if (
    unit === null &&
    line.unit_id !== undefined &&
    line.unit_id !== "" &&
    line.unit_id !== null
  )
    return null;
  const orderLine =
    line.order_line_id === undefined ||
    line.order_line_id === null ||
    line.order_line_id === ""
      ? null
      : positiveInt(Number(line.order_line_id));
  if (
    orderLine === null &&
    line.order_line_id !== undefined &&
    line.order_line_id !== null &&
    line.order_line_id !== ""
  )
    return null;
  const expires =
    typeof line.expires_on === "string" && line.expires_on
      ? line.expires_on
      : null;
  if (expires && !datePattern.test(expires)) return null;

  const result: PurchaseLine = {
    unit_id: unit,
    quantity,
    unit_price: price,
    line_discount: discount,
    order_line_id: orderLine,
    serials: parseSerials(
      typeof line.serials === "string" ? line.serials : null,
    ),
    expires_on: expires,
  };
  if (isUuid(line.product_id)) {
    result.product_id = line.product_id;
  } else if (line.new_product && typeof line.new_product === "object") {
    const product = line.new_product as Record<string, unknown>;
    const name =
      typeof product.name === "string"
        ? product.name.replace(/\s+/g, " ").trim()
        : "";
    const base = positiveInt(Number(product.base_unit_id), 32767);
    if (!name || name.length > 160 || !base) return null;
    result.product = { name, base_unit_id: base };
  } else {
    return null;
  }
  if (result.serials.length > 500 || result.serials.some((s) => s.length > 64))
    return null;
  return result;
}

/** Parses the JSON array of lines, at most 200. */
export function parsePurchaseLines(json: FormDataEntryValue | null) {
  if (typeof json !== "string" || json.length > 400_000) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 200) return null;
  const lines = raw.map(parsePurchaseLine);
  return lines.every((line): line is PurchaseLine => line !== null)
    ? lines
    : null;
}

/** Converts a parsed line to the confirm_purchase line shape. */
export function toCommandLine(line: PurchaseLine) {
  return {
    ...(line.product_id
      ? { product_id: line.product_id }
      : { product: line.product }),
    unit_id: line.unit_id,
    quantity: line.quantity,
    unit_price: String(line.unit_price),
    line_discount: String(line.line_discount),
    order_line_id: line.order_line_id,
    serials: line.serials,
    expires_on: line.expires_on,
  };
}

/** The same arithmetic as the database, for the on-screen preview. */
export function previewTotals(
  lines: { quantity: string; unit_price?: string; line_discount?: string }[],
  discount: string,
  transport: string,
  shipping: string,
) {
  const num = (value: string | undefined) =>
    parseAmount(value ?? "", { allowZero: true }) ?? 0;
  const items = lines.reduce(
    (sum, line) =>
      sum +
      Math.round(num(line.quantity) * num(line.unit_price) * 100) / 100 -
      num(line.line_discount),
    0,
  );
  const total = items - num(discount) + num(transport) + num(shipping);
  return {
    items: Math.round(items * 100) / 100,
    total: Math.round(total * 100) / 100,
  };
}
