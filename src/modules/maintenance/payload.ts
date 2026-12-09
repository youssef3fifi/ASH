// Checks what the billing screen sends before it reaches the database, which
// validates everything again.

import { isUuid, parseAmount } from "../inventory/parse";
import { paymentMethods } from "../sales/cart";

export type BillPayload = {
  labor_charge: number;
  inspection_charge: number;
  discount: number;
  parts: { part_id: string; unit_price: number }[];
  products: {
    product_id: string;
    unit_id: number | null;
    quantity: number;
    unit_price: number | null;
    serials: string[];
  }[];
  payments: { method: string; amount: number; reference: string | null }[];
  customer_agreed: boolean;
  approval_note: string | null;
  note: string | null;
};

function amount(value: unknown, allowZero = true) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  return parseAmount(String(value), { allowZero });
}

function shortText(value: unknown, max: number) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return undefined;
  const clean = value.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  return clean.length > max ? undefined : clean;
}

function list(value: unknown, max: number) {
  if (value === undefined) return [];
  return Array.isArray(value) && value.length <= max ? value : null;
}

export function validateBillPayload(input: unknown): BillPayload | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const labor = amount(raw.labor_charge ?? 0);
  const inspection = amount(raw.inspection_charge ?? 0);
  const discount = amount(raw.discount ?? 0);
  const note = shortText(raw.note, 500);
  const approval = shortText(raw.approval_note, 500);
  const parts = list(raw.parts, 100);
  const products = list(raw.products, 100);
  const payments = list(raw.payments, 5);
  if (
    labor === null ||
    inspection === null ||
    discount === null ||
    note === undefined ||
    approval === undefined ||
    !parts ||
    !products ||
    !payments
  )
    return null;

  const cleanParts: BillPayload["parts"] = [];
  for (const entry of parts) {
    const part = entry as Record<string, unknown>;
    const price = amount(part?.unit_price);
    if (!isUuid(part?.part_id) || price === null) return null;
    cleanParts.push({ part_id: part.part_id, unit_price: price });
  }

  const cleanProducts: BillPayload["products"] = [];
  for (const entry of products) {
    const product = entry as Record<string, unknown>;
    const quantity = amount(product?.quantity, false);
    const price =
      product?.unit_price === null ||
      product?.unit_price === undefined ||
      product?.unit_price === ""
        ? null
        : amount(product.unit_price);
    const unit =
      product?.unit_id === null || product?.unit_id === undefined
        ? null
        : Number(product.unit_id);
    const serials = list(product?.serials, 500);
    if (
      !isUuid(product?.product_id) ||
      quantity === null ||
      (price === null && product?.unit_price) ||
      (unit !== null && (!Number.isInteger(unit) || unit <= 0)) ||
      !serials ||
      !serials.every(
        (serial) => typeof serial === "string" && serial.length <= 80,
      )
    )
      return null;
    cleanProducts.push({
      product_id: product.product_id,
      unit_id: unit,
      quantity,
      unit_price: price,
      serials: serials as string[],
    });
  }

  const cleanPayments: BillPayload["payments"] = [];
  const methods = new Set<string>();
  for (const entry of payments) {
    const payment = entry as Record<string, unknown>;
    const value = amount(payment?.amount);
    const reference = shortText(payment?.reference, 80);
    if (
      typeof payment?.method !== "string" ||
      !(paymentMethods as readonly string[]).includes(payment.method) ||
      methods.has(payment.method) ||
      value === null ||
      reference === undefined
    )
      return null;
    methods.add(payment.method);
    if (value > 0)
      cleanPayments.push({ method: payment.method, amount: value, reference });
  }

  return {
    labor_charge: labor,
    inspection_charge: inspection,
    discount,
    parts: cleanParts,
    products: cleanProducts,
    payments: cleanPayments,
    customer_agreed: raw.customer_agreed === true,
    approval_note: approval,
    note,
  };
}
