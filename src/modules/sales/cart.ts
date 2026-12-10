// Cart arithmetic and payload building for the cashier screen. The database
// recomputes every amount and enforces every rule; this module gives the
// cashier the same numbers before they press pay, and validates what the
// server action receives.

import { foldSearch, fuzzyFilter } from "../../lib/search";
import { isUuid, parseAmount } from "../inventory/parse";

export const paymentMethods = [
  "cash",
  "card",
  "instapay",
  "wallet",
  "bank_transfer",
] as const;
export type PaymentMethod = (typeof paymentMethods)[number];

export type PosUnit = {
  unit_id: number;
  name: string;
  factor: number;
  fractional: boolean;
};

/** One item as the product search returns it. Prices are per base unit. */
export type PosProduct = {
  id: string;
  name: string;
  sku: string;
  serialized: boolean;
  base_unit_id: number;
  min_price: number | null;
  exact: boolean;
  scanned_unit_id: number | null;
  /** The serial number that was scanned, when the search was a serial. */
  scanned_serial?: string | null;
  available: number;
  /** Present on the sale screen's cards, not on search results. */
  category_id?: string | null;
  units: PosUnit[];
  prices: Record<string, number>;
};

export type CartLine = {
  key: string;
  kind: "product" | "service";
  product?: PosProduct;
  description: string;
  unitId: number | null;
  quantity: string;
  /** Typed price per entered unit; empty means the price list's price. */
  price: string;
  lineDiscount: string;
  serials: string;
  /** Serials an invoice being revised already holds (back in stock on save). */
  heldSerials?: string[];
};

export { foldSearch };

/** Serial numbers kept as one newline-separated string by the forms. */
export function splitSerials(text: string) {
  return text
    .split(/[\n,،]+/)
    .map((serial) => serial.trim())
    .filter(Boolean);
}

/** Serials of the same item already picked on the other given lines. */
export function serialsOnOtherLines(
  lines: { key: string; product?: { id: string }; serials: string }[],
  key: string,
  productId: string,
) {
  return lines
    .filter((line) => line.key !== key && line.product?.id === productId)
    .flatMap((line) => splitSerials(line.serials));
}

/**
 * The line number (from 1) that repeats a serial of the same item, either
 * inside itself or from an earlier line, or null when every serial is used
 * once. A serial can only be sold once, so such a payload is refused.
 */
export function repeatedSerialLine(lines: object[]) {
  const seen = new Set<string>();
  for (const [index, entry] of lines.entries()) {
    const line = entry as { product_id?: unknown; serials?: unknown };
    if (typeof line.product_id !== "string" || !Array.isArray(line.serials))
      continue;
    for (const serial of line.serials) {
      if (typeof serial !== "string" || !serial.trim()) continue;
      const id = `${line.product_id}|${serial.trim().toUpperCase()}`;
      if (seen.has(id)) return index + 1;
      seen.add(id);
    }
  }
  return null;
}

/** Items matching every typed word (typos forgiven), exact code first. */
export function filterProducts(products: PosProduct[], term: string) {
  const code = foldSearch(term);
  const matches = fuzzyFilter(
    products,
    term,
    (product) => `${product.name} ${product.sku}`,
  );
  return matches.sort(
    (a, b) =>
      Number(foldSearch(b.sku) === code) - Number(foldSearch(a.sku) === code),
  );
}

/** Money as whole piastres, so sums never drift. */
export function toPiastres(value: number) {
  return Math.round(value * 100);
}
export function fromPiastres(value: number) {
  return value / 100;
}

export function unitOf(line: CartLine): PosUnit | undefined {
  return line.product?.units.find((unit) => unit.unit_id === line.unitId);
}

/** The chosen list's price for the line's unit, or null if the item has none. */
export function listPrice(line: CartLine, priceListId: number) {
  if (line.kind !== "product" || !line.product) return null;
  const base = line.product.prices[String(priceListId)];
  if (base === undefined || base === null) return null;
  const factor = unitOf(line)?.factor ?? 1;
  return fromPiastres(toPiastres(Number(base) * factor));
}

export function linePrice(line: CartLine, priceListId: number) {
  if (line.price.trim() !== "")
    return parseAmount(line.price, { allowZero: true });
  return line.kind === "service" ? null : listPrice(line, priceListId);
}

export type LineTotals = {
  quantity: number | null;
  price: number | null;
  /** Piastres after the line discount, before the invoice discount. */
  net: number | null;
  /** The minimum the line may sell for, in piastres, or null. */
  minimum: number | null;
  baseQuantity: number | null;
};

export function lineTotals(line: CartLine, priceListId: number): LineTotals {
  const quantity = parseAmount(line.quantity);
  const price = linePrice(line, priceListId);
  const discount =
    line.lineDiscount.trim() === ""
      ? 0
      : parseAmount(line.lineDiscount, { allowZero: true });
  const factor = unitOf(line)?.factor ?? 1;
  const baseQuantity = quantity === null ? null : quantity * factor;
  const minimum =
    line.kind === "product" &&
    line.product?.min_price !== null &&
    line.product?.min_price !== undefined &&
    baseQuantity !== null
      ? toPiastres(Number(line.product.min_price) * baseQuantity)
      : null;
  if (quantity === null || price === null || discount === null)
    return { quantity, price, net: null, minimum, baseQuantity };
  const net = toPiastres(quantity * price) - toPiastres(discount);
  return { quantity, price, net: net < 0 ? null : net, minimum, baseQuantity };
}

/** Splits a discount over line amounts like the database: by value, last line takes the rest. */
export function splitDiscount(discount: number, nets: number[]) {
  const total = nets.reduce((sum, value) => sum + value, 0);
  let assigned = 0;
  return nets.map((net, index) => {
    const share =
      index === nets.length - 1
        ? discount - assigned
        : total === 0
          ? 0
          : Math.round((discount * net) / total);
    assigned += share;
    return share;
  });
}

export type CartSummary = {
  valid: boolean;
  itemsTotal: number;
  discount: number;
  total: number;
  /** Indexes of lines whose final amount is under the item's minimum. */
  belowMinimum: number[];
  lines: LineTotals[];
};

export function summarize(
  lines: CartLine[],
  priceListId: number,
  invoiceDiscount: string,
): CartSummary {
  const totals = lines.map((line) => lineTotals(line, priceListId));
  const discount =
    invoiceDiscount.trim() === ""
      ? 0
      : parseAmount(invoiceDiscount, { allowZero: true });
  const nets = totals.map((entry) => entry.net ?? 0);
  const itemsTotal = nets.reduce((sum, value) => sum + value, 0);
  const discountPiastres = discount === null ? 0 : toPiastres(discount);
  const valid =
    lines.length > 0 &&
    totals.every((entry) => entry.net !== null) &&
    discount !== null &&
    discountPiastres <= itemsTotal;
  const shares = splitDiscount(discountPiastres, nets);
  const belowMinimum = totals.flatMap((entry, index) =>
    entry.minimum !== null &&
    entry.net !== null &&
    entry.net - shares[index] < entry.minimum
      ? [index]
      : [],
  );
  return {
    valid,
    itemsTotal: fromPiastres(itemsTotal),
    discount: fromPiastres(discountPiastres),
    total: fromPiastres(itemsTotal - discountPiastres),
    belowMinimum,
    lines: totals,
  };
}

export type TenderSummary = {
  paid: number;
  remaining: number;
  change: number;
  /** Card and transfers cannot exceed the total; only cash gives change. */
  valid: boolean;
};

export function tender(
  total: number,
  amounts: Partial<Record<PaymentMethod, string>>,
): TenderSummary {
  let cash = 0;
  let other = 0;
  let malformed = false;
  for (const method of paymentMethods) {
    const text = amounts[method]?.trim() ?? "";
    if (!text) continue;
    const value = parseAmount(text, { allowZero: true });
    if (value === null) {
      malformed = true;
      continue;
    }
    if (method === "cash") cash = toPiastres(value);
    else other += toPiastres(value);
  }
  const due = toPiastres(total);
  const paid = cash + other;
  const change = Math.max(paid - due, 0);
  return {
    paid: fromPiastres(paid),
    remaining: fromPiastres(Math.max(due - paid, 0)),
    change: fromPiastres(change),
    valid:
      !malformed &&
      paid >= due &&
      other <= due &&
      (cash === 0 || cash - change > 0),
  };
}

export type CheckoutPayload = {
  price_list_id: number;
  customer_id: string | null;
  discount: string;
  internal_note: string | null;
  customer_note: string | null;
  approval_id: string | null;
  lines: (
    | {
        product_id: string;
        unit_id: number;
        quantity: string;
        unit_price: string | null;
        line_discount: string;
        serials: string[];
      }
    | {
        kind: "service";
        description: string;
        quantity: string;
        unit_price: string;
        line_discount: string;
      }
  )[];
  payments: { method: PaymentMethod; amount: string; reference: null }[];
};

function amountText(value: string, allowZero = true) {
  if (value.trim() === "") return "0";
  const parsed = parseAmount(value, { allowZero });
  return parsed === null ? null : String(parsed);
}

/** Builds the command payload, or null when something typed is malformed. */
export function buildPayload(input: {
  priceListId: number;
  customerId: string | null;
  discount: string;
  internalNote: string;
  customerNote: string;
  approvalId: string | null;
  lines: CartLine[];
  payments: Partial<Record<PaymentMethod, string>>;
}): CheckoutPayload | null {
  const discount = amountText(input.discount);
  if (discount === null || input.lines.length === 0) return null;
  const lines: CheckoutPayload["lines"] = [];
  for (const line of input.lines) {
    const quantity = parseAmount(line.quantity);
    const lineDiscount = amountText(line.lineDiscount);
    if (quantity === null || lineDiscount === null) return null;
    if (line.kind === "service") {
      const price = parseAmount(line.price, { allowZero: true });
      const description = line.description.trim();
      if (price === null || !description || description.length > 160)
        return null;
      lines.push({
        kind: "service",
        description,
        quantity: String(quantity),
        unit_price: String(price),
        line_discount: lineDiscount,
      });
    } else {
      if (!line.product || line.unitId === null) return null;
      const typed = line.price.trim();
      const price = typed ? parseAmount(typed, { allowZero: true }) : null;
      if (typed && price === null) return null;
      lines.push({
        product_id: line.product.id,
        unit_id: line.unitId,
        quantity: String(quantity),
        unit_price: price === null ? null : String(price),
        line_discount: lineDiscount,
        serials: splitSerials(line.serials),
      });
    }
  }
  const payments: CheckoutPayload["payments"] = [];
  for (const method of paymentMethods) {
    const text = input.payments[method]?.trim() ?? "";
    if (!text) continue;
    const value = parseAmount(text, { allowZero: true });
    if (value === null) return null;
    if (value > 0)
      payments.push({ method, amount: String(value), reference: null });
  }
  const note = (value: string, max: number) => {
    const text = value.replace(/\s+/g, " ").trim();
    return text ? text.slice(0, max) : null;
  };
  return {
    price_list_id: input.priceListId,
    customer_id: input.customerId,
    discount,
    internal_note: note(input.internalNote, 500),
    customer_note: note(input.customerNote, 300),
    approval_id: input.approvalId,
    lines,
    payments,
  };
}

/** Server-side check of a payload received from the browser. */
export function validatePayload(raw: unknown): CheckoutPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const payload = raw as Record<string, unknown>;
  const list = payload.price_list_id;
  if (typeof list !== "number" || !Number.isInteger(list) || list <= 0)
    return null;
  if (payload.customer_id !== null && !isUuid(payload.customer_id)) return null;
  if (payload.approval_id !== null && !isUuid(payload.approval_id)) return null;
  if (!Array.isArray(payload.lines) || payload.lines.length === 0) return null;
  if (payload.lines.length > 200 || !Array.isArray(payload.payments))
    return null;
  const amount = (value: unknown, allowZero = true) =>
    typeof value === "string" && parseAmount(value, { allowZero }) !== null;
  if (!amount(payload.discount)) return null;
  for (const entry of payload.lines as Record<string, unknown>[]) {
    if (!entry || typeof entry !== "object") return null;
    if (!amount(entry.quantity, false) || !amount(entry.line_discount))
      return null;
    if (entry.kind === "service") {
      if (
        typeof entry.description !== "string" ||
        !entry.description.trim() ||
        entry.description.length > 160 ||
        !amount(entry.unit_price)
      )
        return null;
    } else {
      if (!isUuid(entry.product_id)) return null;
      if (typeof entry.unit_id !== "number" || !Number.isInteger(entry.unit_id))
        return null;
      if (entry.unit_price !== null && !amount(entry.unit_price)) return null;
      if (
        !Array.isArray(entry.serials) ||
        entry.serials.length > 500 ||
        !entry.serials.every(
          (serial) => typeof serial === "string" && serial.length <= 64,
        )
      )
        return null;
    }
  }
  const seen = new Set<string>();
  for (const entry of payload.payments as Record<string, unknown>[]) {
    if (!entry || typeof entry !== "object") return null;
    if (
      !paymentMethods.includes(entry.method as PaymentMethod) ||
      seen.has(entry.method as string) ||
      !amount(entry.amount)
    )
      return null;
    seen.add(entry.method as string);
  }
  for (const field of ["internal_note", "customer_note"] as const) {
    const value = payload[field];
    if (value !== null && (typeof value !== "string" || value.length > 500))
      return null;
  }
  return payload as unknown as CheckoutPayload;
}
