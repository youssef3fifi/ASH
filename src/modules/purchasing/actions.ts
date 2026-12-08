"use server";

import { redirect } from "next/navigation";
import { requireEmployee } from "@/lib/employee-session";
import {
  databaseErrorCode,
  isUuid,
  optionalText,
  parseAmount,
  parseSerials,
  smallId,
} from "@/modules/inventory/parse";
import {
  parsePurchaseLines,
  toCommandLine,
} from "@/modules/purchasing/payload";

const base = "/workspace/purchasing";
const methods = new Set(["cash", "bank_transfer", "instapay", "wallet"]);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export type FormState = { status?: string; row?: number } | undefined;

function withStatus(path: string, status: string) {
  return `${path}${path.includes("?") ? "&" : "?"}status=${status}`;
}

function key(form: FormData) {
  const value = form.get("key");
  return isUuid(value) ? value : null;
}

function text(form: FormData, field: string) {
  const value = form.get(field);
  return typeof value === "string" ? value.trim() : "";
}

/** Money typed in a form: blank is zero; null when malformed. */
function money(form: FormData, field: string) {
  const value = text(form, field);
  if (!value) return 0;
  return parseAmount(value, { allowZero: true });
}

/** The payment block shared by the invoice and pay forms. */
function paymentFromForm(form: FormData) {
  const method = text(form, "method");
  const credit = money(form, "credit_used");
  const reference = optionalText(form.get("reference"), 80);
  if (credit === null || reference === undefined) return null;
  if (method && !methods.has(method)) return null;
  const source = text(form, "cash_source");
  return {
    method: method || null,
    cash_source: method === "cash" ? source || null : null,
    credit_used: String(credit),
    reference: reference ?? null,
  };
}

// Suppliers ------------------------------------------------------------------

export async function saveSupplier(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const id = form.get("id");
  const back = isUuid(id) ? `${base}/suppliers/${id}` : `${base}/suppliers`;
  const name = optionalText(form.get("name"), 120);
  const company = optionalText(form.get("company"), 120);
  const phone = optionalText(form.get("phone"), 30);
  const address = optionalText(form.get("address"), 300);
  const notes = optionalText(form.get("notes"), 1000);
  if (
    !name ||
    company === undefined ||
    phone === undefined ||
    address === undefined ||
    notes === undefined ||
    (id && !isUuid(id))
  )
    redirect(withStatus(back, "invalid"));
  const { data, error } = await supabase.rpc("save_supplier", {
    payload: {
      id: id || null,
      name,
      company,
      phone,
      address,
      notes,
      active:
        form.get("active") === null ? null : form.get("active") === "true",
    },
  });
  if (error) redirect(withStatus(back, databaseErrorCode(error)));
  redirect(withStatus(`${base}/suppliers/${data}`, "saved"));
}

export async function recordSupplierOpening(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const supplier = form.get("supplier_id");
  if (!isUuid(supplier)) redirect(`${base}/suppliers`);
  const back = `${base}/suppliers/${supplier}`;
  const amount = parseAmount(text(form, "amount"));
  const kind = text(form, "kind");
  const note = optionalText(form.get("note"), 500);
  if (!amount || !["payable", "credit"].includes(kind) || note === undefined)
    redirect(withStatus(back, "invalid_amount"));
  const { error } = await supabase.rpc("record_supplier_opening", {
    target_supplier: supplier,
    balance_kind: kind,
    amount,
    note,
    key: key(form),
  });
  redirect(
    withStatus(back, error ? databaseErrorCode(error) : "opening_saved"),
  );
}

// Purchase invoices ----------------------------------------------------------

export async function confirmPurchase(
  _previous: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireEmployee(true);
  const lines = parsePurchaseLines(form.get("lines"));
  if (!lines) return { status: "lines_required" };
  const discount = money(form, "discount");
  const transport = money(form, "transport_cost");
  const shipping = money(form, "shipping_cost");
  const treatment = text(form, "freight_treatment") || "inventory";
  const invoiceNumber = optionalText(form.get("supplier_invoice_number"), 60);
  const note = optionalText(form.get("note"), 500);
  const date = text(form, "invoice_date");
  const order = text(form, "order_id");
  if (
    discount === null ||
    transport === null ||
    shipping === null ||
    !["inventory", "expense"].includes(treatment) ||
    invoiceNumber === undefined ||
    note === undefined ||
    (date && !datePattern.test(date)) ||
    (order && !isUuid(order))
  )
    return { status: "invalid" };

  const supplierMode = text(form, "supplier_mode");
  const supplier: Record<string, unknown> = {};
  if (supplierMode === "existing") {
    const id = form.get("supplier_id");
    if (!isUuid(id)) return { status: "supplier_required" };
    supplier.supplier_id = id;
  } else if (supplierMode === "new") {
    const name = optionalText(form.get("new_supplier_name"), 120);
    const phone = optionalText(form.get("new_supplier_phone"), 30);
    if (!name || phone === undefined) return { status: "invalid" };
    supplier.new_supplier = { name, phone: phone ?? "" };
  } else {
    const label = optionalText(form.get("supplier_label"), 120);
    if (label === undefined) return { status: "invalid" };
    supplier.supplier_label = label;
  }

  let payment = null;
  if (form.get("paid") === "yes") {
    payment = paymentFromForm(form);
    if (!payment) return { status: "invalid" };
  }

  const { data, error } = await supabase.rpc("confirm_purchase", {
    payload: {
      ...supplier,
      supplier_invoice_number: invoiceNumber,
      order_id: order || null,
      invoice_date: date || null,
      discount: String(discount),
      transport_cost: String(transport),
      shipping_cost: String(shipping),
      freight_treatment: treatment,
      note,
      lines: lines.map(toCommandLine),
      payment,
    },
    key: key(form),
  });
  if (error) {
    const row = /row (\d+)/.exec(error.details ?? "")?.[1];
    return {
      status: databaseErrorCode(error),
      row: row ? Number(row) : undefined,
    };
  }
  redirect(withStatus(`${base}/invoices/${data}`, "confirmed"));
}

export async function payPurchaseInvoice(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const invoice = form.get("invoice_id");
  if (!isUuid(invoice)) redirect(base);
  const back = `${base}/invoices/${invoice}`;
  const payment = paymentFromForm(form);
  if (!payment) redirect(withStatus(back, "invalid"));
  const { error } = await supabase.rpc("pay_purchase_invoice", {
    target_invoice: invoice,
    payment,
    key: key(form),
  });
  redirect(withStatus(back, error ? databaseErrorCode(error) : "paid"));
}

/**
 * Sends header fields always, and money fields only when they changed, so a
 * header-only correction works even after the stock was sold.
 */
export async function correctPurchaseInvoice(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const invoice = form.get("invoice_id");
  if (!isUuid(invoice)) redirect(base);
  const back = `${base}/invoices/${invoice}`;
  const reason = optionalText(form.get("reason"), 500);
  const invoiceNumber = optionalText(form.get("supplier_invoice_number"), 60);
  const note = optionalText(form.get("note"), 500);
  const date = text(form, "invoice_date");
  if (!reason) redirect(withStatus(back, "note_required"));
  if (
    invoiceNumber === undefined ||
    note === undefined ||
    !datePattern.test(date)
  )
    redirect(withStatus(back, "invalid"));

  const [current, currentLines] = await Promise.all([
    supabase
      .from("purchase_invoices")
      .select("discount, transport_cost, shipping_cost, freight_treatment")
      .eq("id", invoice)
      .single<{
        discount: number;
        transport_cost: number;
        shipping_cost: number;
        freight_treatment: string;
      }>(),
    supabase
      .from("purchase_invoice_lines")
      .select("id, quantity, unit_price, line_discount")
      .eq("invoice_id", invoice)
      .returns<
        {
          id: number;
          quantity: number;
          unit_price: number;
          line_discount: number;
        }[]
      >(),
  ]);
  if (current.error || currentLines.error)
    redirect(withStatus(back, "not_found"));

  const changes: Record<string, unknown> = {
    supplier_invoice_number: invoiceNumber,
    invoice_date: date,
    note,
  };
  const field = (name: string, previous: number) => {
    const value = money(form, name);
    if (value === null) redirect(withStatus(back, "invalid"));
    if (value !== Number(previous)) changes[name] = String(value);
  };
  field("discount", current.data.discount);
  field("transport_cost", current.data.transport_cost);
  field("shipping_cost", current.data.shipping_cost);
  const treatment = text(form, "freight_treatment");
  if (treatment && treatment !== current.data.freight_treatment)
    changes.freight_treatment = treatment;
  const lineChanges = [];
  for (const line of currentLines.data ?? []) {
    const quantity = parseAmount(text(form, `quantity_${line.id}`));
    const price = money(form, `unit_price_${line.id}`);
    const discount = money(form, `line_discount_${line.id}`);
    if (quantity === null || price === null || discount === null)
      redirect(withStatus(back, "invalid"));
    if (
      quantity !== Number(line.quantity) ||
      price !== Number(line.unit_price) ||
      discount !== Number(line.line_discount)
    )
      lineChanges.push({
        id: line.id,
        quantity,
        unit_price: String(price),
        line_discount: String(discount),
      });
  }
  if (lineChanges.length) changes.lines = lineChanges;

  const { error } = await supabase.rpc("correct_purchase_invoice", {
    target_invoice: invoice,
    changes,
    reason,
    key: key(form),
  });
  redirect(withStatus(back, error ? databaseErrorCode(error) : "corrected"));
}

export async function returnPurchase(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const invoice = form.get("invoice_id");
  if (!isUuid(invoice)) redirect(base);
  const back = `${base}/invoices/${invoice}`;
  const settlement = text(form, "settlement");
  const method = text(form, "refund_method");
  const reason = optionalText(form.get("reason"), 500);
  if (!reason) redirect(withStatus(back, "note_required"));
  if (
    !["refund", "credit", "replacement", "claim"].includes(settlement) ||
    (settlement === "refund" && !methods.has(method))
  )
    redirect(withStatus(back, "invalid"));
  const lines = [];
  for (const id of form.getAll("line_id")) {
    if (typeof id !== "string" || !/^\d{1,12}$/.test(id)) continue;
    const raw = text(form, `quantity_${id}`);
    if (!raw) continue;
    const quantity = parseAmount(raw);
    if (quantity === null) redirect(withStatus(back, "invalid_quantity"));
    const unit = smallId(form.get(`unit_${id}`));
    lines.push({
      line_id: Number(id),
      unit_id: unit,
      quantity,
      bucket:
        text(form, `bucket_${id}`) === "damaged" ? "damaged" : "available",
      serials: parseSerials(form.get(`serials_${id}`)),
      replacement_serials: parseSerials(form.get(`replacement_${id}`)),
    });
  }
  if (!lines.length) redirect(withStatus(back, "lines_required"));
  const { error } = await supabase.rpc("return_purchase", {
    target_invoice: invoice,
    payload: {
      settlement,
      refund_method: settlement === "refund" ? method : null,
      reason,
      lines,
    },
    key: key(form),
  });
  redirect(withStatus(back, error ? databaseErrorCode(error) : "returned"));
}

export async function resolvePurchaseClaim(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const invoice = form.get("invoice_id");
  const claim = form.get("return_id");
  if (!isUuid(invoice) || !isUuid(claim)) redirect(base);
  const back = `${base}/invoices/${invoice}`;
  const resolution = text(form, "resolution");
  const method = text(form, "refund_method");
  const note = optionalText(form.get("note"), 500);
  if (
    !["replaced", "refunded", "credited", "rejected"].includes(resolution) ||
    (resolution === "refunded" && !methods.has(method)) ||
    note === undefined
  )
    redirect(withStatus(back, "invalid"));
  const serials: Record<string, string[]> = {};
  for (const [name, value] of form.entries()) {
    const match = /^replacement_(\d{1,12})$/.exec(name);
    if (match) serials[match[1]] = parseSerials(value);
  }
  const { error } = await supabase.rpc("resolve_purchase_claim", {
    target_return: claim,
    resolution,
    refund_method: resolution === "refunded" ? method : null,
    replacement_serials: serials,
    note,
    key: key(form),
  });
  redirect(withStatus(back, error ? databaseErrorCode(error) : "resolved"));
}

// Purchase orders ------------------------------------------------------------

export async function createPurchaseOrder(
  _previous: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireEmployee(true);
  const supplier = form.get("supplier_id");
  const note = optionalText(form.get("note"), 500);
  const lines = parsePurchaseLines(form.get("lines"));
  if (!isUuid(supplier)) return { status: "supplier_required" };
  if (!lines || lines.some((line) => !line.product_id))
    return { status: "lines_required" };
  if (note === undefined) return { status: "invalid" };
  const { data, error } = await supabase.rpc("create_purchase_order", {
    payload: {
      supplier_id: supplier,
      note,
      lines: lines.map((line) => ({
        product_id: line.product_id,
        unit_id: line.unit_id,
        quantity: line.quantity,
        expected_price: line.unit_price ? String(line.unit_price) : "",
      })),
    },
    key: key(form),
  });
  if (error) return { status: databaseErrorCode(error) };
  redirect(withStatus(`${base}/orders/${data}`, "order_saved"));
}

export async function closePurchaseOrder(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const order = form.get("order_id");
  if (!isUuid(order)) redirect(`${base}/orders`);
  const back = `${base}/orders/${order}`;
  const { error } = await supabase.rpc("close_purchase_order", {
    target_order: order,
    cancel: form.get("cancel") === "true",
  });
  redirect(
    withStatus(back, error ? databaseErrorCode(error) : "order_closed_ok"),
  );
}

// Attachments ----------------------------------------------------------------

const fileTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
const documentPaths: Record<string, string> = {
  purchase_invoice: "invoices",
  purchase_order: "orders",
};

export async function uploadPurchaseAttachment(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const documentType = text(form, "document_type");
  const documentId = form.get("document_id");
  const page = documentPaths[documentType];
  if (!page || !isUuid(documentId)) redirect(base);
  const back = `${base}/${page}/${documentId}`;
  const file = form.get("file");
  if (
    !(file instanceof File) ||
    !Object.hasOwn(fileTypes, file.type) ||
    file.size < 1 ||
    file.size > 10 * 1024 * 1024
  )
    redirect(withStatus(back, "invalid_file"));
  const path = `${documentType}/${documentId}/${crypto.randomUUID()}.${fileTypes[file.type]}`;
  const upload = await supabase.storage
    .from("purchase-attachments")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (upload.error) redirect(withStatus(back, "upload_failed"));
  const { error } = await supabase.rpc("add_purchase_attachment", {
    doc_type: documentType,
    doc_id: documentId,
    path,
    original_name: file.name.slice(0, 160) || "مرفق",
    mime: file.type,
    size: file.size,
  });
  redirect(withStatus(back, error ? databaseErrorCode(error) : "uploaded"));
}
