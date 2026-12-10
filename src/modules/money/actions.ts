"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireEmployee } from "@/lib/employee-session";
import {
  databaseErrorCode,
  isUuid,
  optionalText,
  parseAmount,
  parseSerials,
} from "@/modules/inventory/parse";
import { paymentMethods } from "@/modules/sales/cart";
import {
  parseDate,
  parseDays,
  parsePlan,
  parseReturnLines,
  parseSplit,
} from "./payload";

function text(form: FormData, field: string) {
  const value = form.get(field);
  return typeof value === "string" ? value.trim() : "";
}

function texts(form: FormData, field: string) {
  return form
    .getAll(field)
    .map((value) => (typeof value === "string" ? value.trim() : ""));
}

function key(form: FormData) {
  const value = form.get("key");
  return isUuid(value) ? value : null;
}

function withStatus(path: string, status: string) {
  return `${path}${path.includes("?") ? "&" : "?"}status=${status}`;
}

/** The page to return to: an in-app path from the form, else `fallback`. */
function backPath(form: FormData, fallback: string) {
  const value = text(form, "back");
  return value.startsWith("/workspace") && !value.startsWith("//")
    ? value.replace(/[?&]status=[a-z_]+/g, "")
    : fallback;
}

function method(form: FormData, field = "method") {
  const value = text(form, field);
  return (paymentMethods as readonly string[]).includes(value) ? value : null;
}

function uuidField(form: FormData, field: string) {
  const value = form.get(field);
  return isUuid(value) ? value : null;
}

/** Calls a database command and returns to `back` with its result. */
async function run(
  back: string,
  command: string,
  args: Record<string, unknown>,
  success: string,
  errorBack = back,
): Promise<never> {
  const { supabase } = await requireEmployee(true);
  const { error } = await supabase.rpc(command, args);
  revalidatePath("/workspace", "layout");
  redirect(
    error
      ? withStatus(errorBack, databaseErrorCode(error))
      : withStatus(back, success),
  );
}

// Custody handovers ------------------------------------------------------------

/** The technician tells the cashier they are bringing cash. */
export async function startHandover(form: FormData) {
  const back = "/workspace/tasks";
  const amount = parseAmount(text(form, "amount"));
  const note = optionalText(form.get("note"), 500);
  if (amount === null || note === undefined)
    redirect(withStatus(back, "invalid_amount"));
  await run(
    back,
    "start_custody_handover",
    { amount, note, key: key(form) },
    "handover_started",
  );
}

/** The cashier counts the cash and confirms what actually arrived. */
export async function confirmHandover(form: FormData) {
  const back = "/workspace/money/handovers";
  const target = uuidField(form, "handover_id");
  const received = parseAmount(text(form, "received"));
  const note = optionalText(form.get("note"), 500);
  if (!target) redirect(withStatus(back, "invalid"));
  if (received === null || note === undefined)
    redirect(withStatus(back, "invalid_amount"));
  await run(
    back,
    "confirm_custody_handover",
    { target, received, note, key: key(form) },
    "handover_confirmed",
  );
}

export async function cancelHandover(form: FormData) {
  const back = backPath(form, "/workspace/tasks");
  const target = uuidField(form, "handover_id");
  const note = optionalText(form.get("note"), 500);
  if (!target || note === undefined) redirect(withStatus(back, "invalid"));
  await run(
    back,
    "cancel_custody_handover",
    { target, note },
    "handover_cancelled",
  );
}

// Expenses and owner money -----------------------------------------------------

export async function recordExpense(form: FormData) {
  const back = "/workspace/money/expense";
  const amount = parseAmount(text(form, "amount"));
  const description = optionalText(form.get("description"), 300);
  const spentOn = parseDate(text(form, "expense_date"));
  const employee = text(form, "employee_id");
  const pay = method(form);
  if (amount === null) redirect(withStatus(back, "invalid_amount"));
  if (!description) redirect(withStatus(back, "description_required"));
  if (spentOn === undefined || !pay || (employee && !isUuid(employee)))
    redirect(withStatus(back, "invalid"));
  await run(
    back,
    "record_expense",
    {
      payload: {
        amount: String(amount),
        description,
        method: pay,
        expense_date: spentOn ?? "",
        employee_id: employee,
      },
      key: key(form),
    },
    "expense_saved",
  );
}

export async function recordOwnerTransaction(form: FormData) {
  const back = "/workspace/funds/owner";
  const kind = text(form, "kind");
  const amount = parseAmount(text(form, "amount"));
  const note = optionalText(form.get("note"), 500);
  const pay = method(form);
  if (amount === null) redirect(withStatus(back, "invalid_amount"));
  if (!["deposit", "withdrawal"].includes(kind) || !pay || note === undefined)
    redirect(withStatus(back, "invalid"));
  await run(
    back,
    "record_owner_transaction",
    {
      payload: { kind, amount: String(amount), method: pay, note },
      key: key(form),
    },
    "owner_saved",
  );
}

// Returns and warranty -----------------------------------------------------------

function invoicePath(form: FormData, tab: string) {
  const invoice = uuidField(form, "invoice_id");
  if (!invoice) redirect("/workspace/sales");
  return { invoice, back: `/workspace/sales/${invoice}?tab=${tab}` };
}

export async function createReturn(form: FormData) {
  const { invoice, back } = invoicePath(form, "return");
  const lineIds = texts(form, "line_id");
  const quantities = texts(form, "quantity");
  const conditions = texts(form, "condition");
  const serials = texts(form, "serials");
  const parsed = parseReturnLines(
    lineIds.map((lineId, index) => ({
      lineId,
      quantity: quantities[index] ?? "",
      condition: conditions[index] ?? "good",
      serials: serials[index] ?? "",
    })),
  );
  const reason = optionalText(form.get("reason"), 500);
  const refund = method(form, "refund_method");
  if (!parsed.ok) redirect(withStatus(back, parsed.status));
  if (reason === undefined || !refund) redirect(withStatus(back, "invalid"));
  await run(
    `/workspace/sales/${invoice}`,
    "create_sales_return",
    {
      target_invoice: invoice,
      payload: { lines: parsed.lines, reason, refund_method: refund },
      key: key(form),
    },
    "return_saved",
    back,
  );
}

export async function claimWarranty(form: FormData) {
  const { invoice, back } = invoicePath(form, "warranty");
  const lineId = text(form, "line_id");
  const quantity = parseAmount(text(form, "quantity"));
  const fault = optionalText(form.get("fault"), 500);
  const refund = method(form, "refund_method");
  if (!/^\d{1,15}$/.test(lineId) || quantity === null)
    redirect(withStatus(back, "invalid_quantity"));
  if (!fault) redirect(withStatus(back, "fault_required"));
  if (!refund) redirect(withStatus(back, "invalid"));
  await run(
    `/workspace/sales/${invoice}`,
    "claim_warranty",
    {
      target_invoice: invoice,
      payload: {
        line_id: Number(lineId),
        quantity,
        fault,
        refund_method: refund,
        serials: parseSerials(form.get("serials")),
        replacement_serials: parseSerials(form.get("replacement_serials")),
      },
      key: key(form),
    },
    "warranty_saved",
    back,
  );
}

// Repair warranty and commission split ---------------------------------------------

export async function saveRepairWarrantyDefault(form: FormData) {
  const back = "/workspace/maintenance/settings";
  const days = parseDays(text(form, "warranty_days"));
  if (days === undefined || days === null)
    redirect(withStatus(back, "invalid_days"));
  await run(
    back,
    "save_repair_warranty_default",
    { days },
    "warranty_days_saved",
  );
}

export async function setRepairWarranty(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace/maintenance");
  const back = `/workspace/maintenance/jobs/${target}?tab=money`;
  const days = parseDays(text(form, "warranty_days"));
  if (days === undefined) redirect(withStatus(back, "invalid_days"));
  await run(
    back,
    "set_repair_warranty",
    { target, days },
    "warranty_days_saved",
  );
}

export async function setCommissionSplit(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace/maintenance");
  const back = `/workspace/maintenance/jobs/${target}?tab=money`;
  const technicians = texts(form, "technician_id");
  const percents = texts(form, "percent");
  const parsed = parseSplit(
    technicians.map((technicianId, index) => ({
      technicianId,
      percent: percents[index] ?? "",
    })),
  );
  if (!parsed.ok) redirect(withStatus(back, parsed.status));
  await run(
    back,
    "set_commission_split",
    { target, shares: parsed.shares },
    "split_saved",
  );
}

// Compensation -----------------------------------------------------------------

export async function savePlan(form: FormData) {
  const target = uuidField(form, "employee_id");
  const back = backPath(form, "/workspace/employees/commissions");
  const note = optionalText(form.get("note"), 500);
  if (!target || note === undefined) redirect(withStatus(back, "invalid"));
  const parsed = parsePlan({
    payType: text(form, "pay_type"),
    percent: text(form, "commission_percent"),
    salary: text(form, "salary"),
    note,
  });
  if (!parsed.ok) redirect(withStatus(back, parsed.status));
  await run(
    back,
    "save_compensation_plan",
    { target, payload: parsed.plan },
    "plan_saved",
  );
}

export async function payCommission(form: FormData) {
  const target = uuidField(form, "employee_id");
  const back = backPath(form, "/workspace/employees/commissions");
  const amount = parseAmount(text(form, "amount"));
  const note = optionalText(form.get("note"), 500);
  const pay = method(form);
  if (!target || !pay || note === undefined)
    redirect(withStatus(back, "invalid"));
  if (amount === null) redirect(withStatus(back, "invalid_amount"));
  await run(
    back,
    "pay_commission",
    {
      target,
      payload: { amount: String(amount), method: pay, note },
      key: key(form),
    },
    "commission_paid",
  );
}
