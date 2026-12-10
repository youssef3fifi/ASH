"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireEmployee } from "@/lib/employee-session";
import type { Suggestion } from "@/components/suggest-input";
import {
  databaseErrorCode,
  isUuid,
  normalizeDigits,
  optionalText,
  parseAmount,
} from "@/modules/inventory/parse";
import { validateOpeningBalance } from "@/modules/shifts/opening-balance";
import { repeatedSerialLine, validatePayload, type PosProduct } from "./cart";

export type ActionState = { status?: string } | undefined;
export type CommandResult =
  | { ok: true; id: string; number?: number; change?: number }
  | { ok: false; status: string; line?: number };

function text(form: FormData, field: string) {
  const value = form.get(field);
  return typeof value === "string" ? value.trim() : "";
}

function key(form: FormData) {
  const value = form.get("key");
  return isUuid(value) ? value : null;
}

function withStatus(path: string, status: string) {
  return `${path}${path.includes("?") ? "&" : "?"}status=${status}`;
}

function failure(error: { message?: string; details?: string | null }) {
  const line = /line (\d+)/.exec(error.details ?? "")?.[1];
  return {
    ok: false as const,
    status: databaseErrorCode(error),
    line: line ? Number(line) : undefined,
  };
}

// Shifts ---------------------------------------------------------------------

export async function openShift(
  _previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase, employee } = await requireEmployee(true);
  const raw = text(form, "opening_balance");
  if (validateOpeningBalance(raw)) return { status: "invalid_amount" };
  const counted = parseAmount(normalizeDigits(raw), { allowZero: true });
  if (counted === null) return { status: "invalid_amount" };
  const { data, error } = await supabase.rpc("open_shift", {
    counted,
    key: key(form),
  });
  if (error) return { status: databaseErrorCode(error) };
  const { data: difference } = await supabase
    .from("cash_shifts")
    .select("opening_counted, opening_expected")
    .eq("id", data as string)
    .eq("cashier_id", employee.id)
    .maybeSingle<{ opening_counted: number; opening_expected: number }>();
  const differs =
    difference &&
    Number(difference.opening_counted) !== Number(difference.opening_expected);
  revalidatePath("/workspace", "layout");
  redirect(
    withStatus(
      "/workspace/pos",
      differs ? "shift_opened_difference" : "shift_opened",
    ),
  );
}

export async function closeShift(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const raw = text(form, "closing_counted");
  const counted = raw
    ? parseAmount(normalizeDigits(raw), { allowZero: true })
    : null;
  const note = optionalText(form.get("note"), 500);
  if ((raw && counted === null) || note === undefined)
    redirect(withStatus("/workspace/sales/shift", "invalid_amount"));
  const { error } = await supabase.rpc("close_shift", {
    counted,
    note,
    key: key(form),
  });
  revalidatePath("/workspace", "layout");
  redirect(
    withStatus(
      error ? "/workspace/sales/shift" : "/workspace",
      error ? databaseErrorCode(error) : "shift_closed",
    ),
  );
}

// Cashier screen ---------------------------------------------------------------

export async function findProducts(
  term: string,
): Promise<PosProduct[] | { status: string }> {
  const { supabase } = await requireEmployee();
  const search = typeof term === "string" ? term.trim().slice(0, 80) : "";
  if (!search) return [];
  const { data, error } = await supabase.rpc("pos_find_products", {
    search,
  });
  if (error) return { status: databaseErrorCode(error) };
  return (data ?? []) as PosProduct[];
}

export type CustomerOption = { id: string; name: string; phone: string };

export async function findCustomers(term: string): Promise<CustomerOption[]> {
  const { supabase } = await requireEmployee();
  const search = typeof term === "string" ? term.trim().slice(0, 60) : "";
  if (search.length < 2) return [];
  const { data } = await supabase.rpc("search_customers", {
    term: search,
    max_rows: 8,
  });
  return (data ?? []) as CustomerOption[];
}

/** Customer names for the customers list's search box; a tap opens the file. */
export async function customerSuggestions(term: string): Promise<Suggestion[]> {
  return (await findCustomers(term)).map((customer) => ({
    key: customer.id,
    label: customer.name,
    hint: customer.phone,
    href: `/workspace/customers/${customer.id}`,
  }));
}

/** Serial numbers in stock for one item, oldest first. */
export async function availableSerials(productId: string): Promise<string[]> {
  const { supabase } = await requireEmployee();
  if (!isUuid(productId)) return [];
  const { data, error } = await supabase.rpc("available_serials", {
    target_product: productId,
  });
  if (error || !Array.isArray(data)) return [];
  return data as string[];
}

export async function addCustomer(
  name: string,
  phone: string,
): Promise<
  { ok: true; customer: CustomerOption } | { ok: false; status: string }
> {
  const { supabase } = await requireEmployee(true);
  const cleanName = optionalText(name, 120);
  const cleanPhone = normalizeDigits(typeof phone === "string" ? phone : "");
  if (!cleanName) return { ok: false, status: "invalid" };
  const { data, error } = await supabase.rpc("save_customer", {
    payload: { name: cleanName, phone: cleanPhone },
  });
  if (error) return { ok: false, status: databaseErrorCode(error) };
  return {
    ok: true,
    customer: { id: data as string, name: cleanName, phone: cleanPhone },
  };
}

/** The administrator types their approval code on the cashier's screen. */
export async function requestApproval(
  code: string,
): Promise<{ ok: true; id: string } | { ok: false; status: string }> {
  const { supabase } = await requireEmployee(true);
  const clean = normalizeDigits(typeof code === "string" ? code : "");
  if (!/^\d{4,8}$/.test(clean)) return { ok: false, status: "approval_wrong" };
  const { data, error } = await supabase.rpc("request_price_approval", {
    code: clean,
  });
  if (error) return { ok: false, status: databaseErrorCode(error) };
  if (!data) return { ok: false, status: "approval_wrong" };
  return { ok: true, id: data as string };
}

/**
 * Finalizes the sale. The browser keeps the key until the sale succeeds, so a
 * retry after a lost response returns the same invoice.
 */
export async function checkout(
  payload: unknown,
  operationKey: string,
): Promise<CommandResult> {
  const { supabase } = await requireEmployee(true);
  const valid = validatePayload(payload);
  if (!valid || !isUuid(operationKey)) return { ok: false, status: "invalid" };
  const repeated = repeatedSerialLine(valid.lines);
  if (repeated)
    return { ok: false, status: "duplicate_serial", line: repeated };
  const { data, error } = await supabase.rpc("checkout_sale", {
    payload: valid,
    key: operationKey,
  });
  if (error) return failure(error);
  const { data: saved } = await supabase
    .from("sales_invoices")
    .select("number, change_due")
    .eq("id", data as string)
    .maybeSingle<{ number: number; change_due: number }>();
  revalidatePath("/workspace/sales");
  return {
    ok: true,
    id: data as string,
    number: saved ? Number(saved.number) : undefined,
    change: saved ? Number(saved.change_due) : undefined,
  };
}

export async function reviseSale(
  invoiceId: string,
  payload: unknown,
  reason: string,
  operationKey: string,
): Promise<CommandResult> {
  const { supabase } = await requireEmployee(true);
  const valid = validatePayload(payload);
  const note = optionalText(reason, 500);
  if (
    !valid ||
    !isUuid(invoiceId) ||
    !isUuid(operationKey) ||
    note === undefined
  )
    return { ok: false, status: "invalid" };
  const repeated = repeatedSerialLine(valid.lines);
  if (repeated)
    return { ok: false, status: "duplicate_serial", line: repeated };
  const { error } = await supabase.rpc("revise_sale", {
    target_invoice: invoiceId,
    payload: valid,
    reason: note,
    key: operationKey,
  });
  if (error) return failure(error);
  revalidatePath(`/workspace/sales/${invoiceId}`);
  return { ok: true, id: invoiceId };
}

export async function cancelSale(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const invoice = form.get("invoice_id");
  if (!isUuid(invoice)) redirect("/workspace/sales");
  const back = `/workspace/sales/${invoice}`;
  const reason = optionalText(form.get("reason"), 500);
  if (!reason) redirect(withStatus(back, "reason_required"));
  const { error } = await supabase.rpc("cancel_sale", {
    target_invoice: invoice,
    reason,
    key: key(form),
  });
  redirect(withStatus(back, error ? databaseErrorCode(error) : "cancelled_ok"));
}

// Administrator ----------------------------------------------------------------

export async function saveShopSettings(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const back = "/workspace/funds/settings";
  const name = optionalText(form.get("shop_name"), 80);
  const phone = optionalText(form.get("phone"), 40);
  const address = optionalText(form.get("address"), 200);
  const footer = optionalText(form.get("receipt_footer"), 200);
  const width = text(form, "receipt_width");
  if (
    !name ||
    phone === undefined ||
    address === undefined ||
    footer === undefined ||
    !["58", "80"].includes(width)
  )
    redirect(withStatus(back, "invalid"));
  const { error } = await supabase.rpc("save_shop_settings", {
    payload: {
      shop_name: name,
      phone,
      address,
      receipt_footer: footer,
      receipt_width: width,
    },
  });
  redirect(
    withStatus(back, error ? databaseErrorCode(error) : "settings_saved"),
  );
}

export async function setApprovalCode(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const back = "/workspace/funds/settings";
  const code = normalizeDigits(text(form, "code"));
  if (
    !/^\d{4,8}$/.test(code) ||
    code !== normalizeDigits(text(form, "confirm"))
  )
    redirect(withStatus(back, "invalid_code"));
  const { error } = await supabase.rpc("set_price_approval_code", { code });
  redirect(withStatus(back, error ? databaseErrorCode(error) : "code_saved"));
}

export async function reviewDiscrepancy(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const back = "/workspace/funds/counts";
  const target = form.get("discrepancy_id");
  const decision = text(form, "decision");
  const note = optionalText(form.get("note"), 500);
  if (
    !isUuid(target) ||
    !["settle", "dismiss"].includes(decision) ||
    note === undefined
  )
    redirect(withStatus(back, "invalid"));
  const { error } = await supabase.rpc("review_cash_discrepancy", {
    target,
    decision,
    note,
    key: key(form),
  });
  redirect(withStatus(back, error ? databaseErrorCode(error) : "reviewed"));
}
