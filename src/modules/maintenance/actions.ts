"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireEmployee } from "@/lib/employee-session";
import {
  databaseErrorCode,
  isUuid,
  normalizeDigits,
  optionalText,
  parseAmount,
  parseSerials,
} from "@/modules/inventory/parse";
import { paymentMethods, repeatedSerialLine } from "@/modules/sales/cart";
import { validateBillPayload } from "./payload";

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

/** The page to return to: an in-app path from the form, else `fallback`. */
function backPath(form: FormData, fallback: string) {
  const value = text(form, "back");
  return value.startsWith("/workspace") && !value.startsWith("//")
    ? value.replace(/[?&]status=[a-z_]+/g, "")
    : fallback;
}

function jobPath(id: string, tab?: string) {
  return `/workspace/maintenance/jobs/${id}${tab ? `?tab=${tab}` : ""}`;
}

/** Calls a database command and returns to `back` with its result. */
type Supabase = Awaited<ReturnType<typeof requireEmployee>>["supabase"];

/**
 * A workshop job moves to «قيد الصيانة» on its own once someone works on it
 * (diagnosis, price or parts), so nobody has to press «بدء الصيانة».
 * Best effort: if it can't move, the job just stays where it was.
 */
async function startWorkIfReceived(supabase: Supabase, target: string) {
  const { data } = await supabase
    .from("repair_jobs")
    .select("kind, status")
    .eq("id", target)
    .maybeSingle<{ kind: string; status: string }>();
  if (data?.kind !== "workshop" || data.status !== "received") return;
  await supabase.rpc("set_repair_status", {
    target,
    new_status: "under_repair",
    note: null,
    key: null,
  });
}

async function run(
  back: string,
  command: string,
  args: Record<string, unknown>,
  success: string,
  { startsWork }: { startsWork?: string } = {},
): Promise<never> {
  const { supabase } = await requireEmployee(true);
  const { error } = await supabase.rpc(command, args);
  if (!error && startsWork) await startWorkIfReceived(supabase, startsWork);
  revalidatePath("/workspace", "layout");
  redirect(withStatus(back, error ? databaseErrorCode(error) : success));
}

function uuidField(form: FormData, field: string) {
  const value = form.get(field);
  return isUuid(value) ? value : null;
}

function money(form: FormData, field: string, allowZero = true) {
  const raw = text(form, field);
  if (!raw) return null;
  return parseAmount(normalizeDigits(raw), { allowZero });
}

function method(form: FormData) {
  const value = text(form, "method");
  return (paymentMethods as readonly string[]).includes(value) ? value : null;
}

// Settings --------------------------------------------------------------------

export async function saveFees(form: FormData) {
  const back = "/workspace/maintenance/settings";
  const workshop = money(form, "workshop_fee");
  const home = money(form, "home_fee");
  if (workshop === null || home === null)
    redirect(withStatus(back, "invalid_amount"));
  await run(
    back,
    "save_maintenance_settings",
    { workshop_fee: workshop, home_fee: home },
    "fees_saved",
  );
}

// Customers -------------------------------------------------------------------

function customerFields(form: FormData) {
  const name = optionalText(form.get("name"), 120);
  const phone = normalizeDigits(text(form, "phone"));
  const notes = optionalText(form.get("notes"), 500);
  const address = optionalText(form.get("address"), 300);
  const label = optionalText(form.get("address_label"), 40);
  if (
    !name ||
    notes === undefined ||
    address === undefined ||
    label === undefined
  )
    return null;
  return { name, phone, notes, address, address_label: label };
}

export async function createCustomer(form: FormData) {
  const back = backPath(form, "/workspace/customers/new");
  const fields = customerFields(form);
  if (!fields) redirect(withStatus(back, "invalid"));
  const { supabase } = await requireEmployee(true);
  const { data, error } = await supabase.rpc("save_customer", {
    payload: fields,
  });
  if (error) redirect(withStatus(back, databaseErrorCode(error)));
  const { count } = await supabase
    .from("customers")
    .select("id", { count: "exact", head: true })
    .eq("phone", fields.phone)
    .neq("id", data as string);
  revalidatePath("/workspace/customers");
  redirect(
    withStatus(
      `/workspace/customers/${data as string}`,
      count ? "duplicate_phone" : "customer_saved",
    ),
  );
}

export async function updateCustomer(form: FormData) {
  const target = uuidField(form, "customer_id");
  if (!target) redirect("/workspace/customers");
  const back = `/workspace/customers/${target}?tab=info`;
  const fields = customerFields(form);
  if (!fields) redirect(withStatus(back, "invalid"));
  await run(
    back,
    "update_customer",
    {
      target,
      payload: { name: fields.name, phone: fields.phone, notes: fields.notes },
    },
    "customer_saved",
  );
}

export async function addAddress(form: FormData) {
  const target = uuidField(form, "customer_id");
  if (!target) redirect("/workspace/customers");
  const back = `/workspace/customers/${target}?tab=info`;
  const address = optionalText(form.get("address"), 300);
  const label = optionalText(form.get("address_label"), 40);
  if (!address || label === undefined)
    redirect(withStatus(back, "address_required"));
  await run(
    back,
    "add_customer_address",
    { target, address_label: label, address_text: address },
    "address_saved",
  );
}

export async function archiveAddress(form: FormData) {
  const target = uuidField(form, "address_id");
  const back = backPath(form, "/workspace/customers");
  if (!target) redirect(withStatus(back, "invalid"));
  await run(back, "archive_customer_address", { target }, "address_archived");
}

export async function createComplaint(form: FormData) {
  const customer = uuidField(form, "customer_id");
  const back = backPath(form, "/workspace/customers/complaints");
  const details = optionalText(form.get("details"), 1000);
  const job = uuidField(form, "job_id");
  if (!customer || !details) redirect(withStatus(back, "invalid"));
  await run(
    back,
    "create_complaint",
    { payload: { customer_id: customer, job_id: job, details } },
    "complaint_saved",
  );
}

export async function updateComplaint(form: FormData) {
  const target = uuidField(form, "complaint_id");
  const back = backPath(form, "/workspace/customers/complaints");
  const status = text(form, "new_status");
  const note = optionalText(form.get("note"), 1000);
  if (
    !target ||
    !["open", "in_progress", "resolved"].includes(status) ||
    note === undefined
  )
    redirect(withStatus(back, "invalid"));
  if (status === "resolved" && !note)
    redirect(withStatus(back, "note_required"));
  await run(
    back,
    "update_complaint",
    { target, new_status: status, note },
    "complaint_updated",
  );
}

export async function saveProductRequest(form: FormData) {
  const customer = uuidField(form, "customer_id");
  const back = backPath(form, "/workspace/customers/requests");
  const product = uuidField(form, "product_id");
  const description = optionalText(form.get("description"), 200);
  const quantity = money(form, "quantity", false);
  const note = optionalText(form.get("note"), 500);
  if (
    !customer ||
    (!product && !description) ||
    description === undefined ||
    quantity === null ||
    note === undefined
  )
    redirect(withStatus(back, "invalid"));
  await run(
    back,
    "save_product_request",
    {
      payload: {
        customer_id: customer,
        product_id: product,
        description,
        quantity,
        note,
      },
    },
    "request_saved",
  );
}

export async function closeProductRequest(form: FormData) {
  const target = uuidField(form, "request_id");
  const back = backPath(form, "/workspace/customers/requests");
  const outcome = text(form, "outcome");
  const note = optionalText(form.get("note"), 500);
  if (!target || !["done", "cancelled"].includes(outcome) || note === undefined)
    redirect(withStatus(back, "invalid"));
  await run(
    back,
    "close_product_request",
    { target, outcome, closing_note: note },
    "request_closed",
  );
}

// Jobs ------------------------------------------------------------------------

export async function createJob(form: FormData) {
  const back = "/workspace/maintenance/new";
  const kind = text(form, "kind") === "home" ? "home" : "workshop";
  const backWithKind = `${back}?kind=${kind}`;
  const { supabase } = await requireEmployee(true);
  let customer = uuidField(form, "customer_id");
  if (!customer) {
    const name = optionalText(form.get("customer_name"), 120);
    const phone = normalizeDigits(text(form, "customer_phone"));
    if (!name) redirect(withStatus(backWithKind, "customer_not_found"));
    const { data, error } = await supabase.rpc("save_customer", {
      payload: { name, phone },
    });
    if (error) redirect(withStatus(backWithKind, databaseErrorCode(error)));
    customer = data as string;
  }
  const fields: Record<string, string | null | undefined> = {
    device_type: optionalText(form.get("device_type"), 80),
    brand: optionalText(form.get("brand"), 80),
    model: optionalText(form.get("model"), 80),
    serial_number: optionalText(form.get("serial_number"), 80),
    specs: optionalText(form.get("specs"), 500),
    problem: optionalText(form.get("problem"), 1000),
    address: optionalText(form.get("address"), 300),
  };
  if (
    Object.values(fields).some((value) => value === undefined) ||
    !fields.device_type ||
    !fields.problem
  )
    redirect(withStatus(backWithKind, "invalid"));
  const quoted = text(form, "quoted_price");
  const inspection = text(form, "inspection_charge");
  if (
    (quoted && money(form, "quoted_price") === null) ||
    (inspection && money(form, "inspection_charge") === null)
  )
    redirect(withStatus(backWithKind, "invalid_amount"));
  const date = text(form, "appointment_date");
  const start = text(form, "window_start");
  const end = text(form, "window_end");
  const expected = text(form, "expected_date");
  const dateOk = (value: string) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value);
  const timeOk = (value: string) => !value || /^\d{2}:\d{2}$/.test(value);
  if (!dateOk(date) || !dateOk(expected) || !timeOk(start) || !timeOk(end))
    redirect(withStatus(backWithKind, "invalid"));
  const technician = uuidField(form, "technician_id");
  const { data, error } = await supabase.rpc("create_repair_job", {
    payload: {
      kind,
      customer_id: customer,
      address_id: uuidField(form, "address_id"),
      ...fields,
      quoted_price: quoted ? money(form, "quoted_price") : null,
      inspection_charge: inspection ? money(form, "inspection_charge") : null,
      appointment_date: date || null,
      window_start: start || null,
      window_end: end || null,
      expected_date: expected || null,
      technician_id: technician,
    },
    key: key(form),
  });
  if (error) redirect(withStatus(backWithKind, databaseErrorCode(error)));
  revalidatePath("/workspace", "layout");
  redirect(withStatus(jobPath(data as string), "job_created"));
}

export async function updateJobDetails(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace");
  const back = backPath(form, jobPath(target));
  const payload: Record<string, string | null> = {};
  for (const [field, max] of [
    ["device_type", 80],
    ["brand", 80],
    ["model", 80],
    ["serial_number", 80],
    ["specs", 500],
    ["diagnosis", 2000],
    ["repair_details", 2000],
  ] as const) {
    if (!form.has(field)) continue;
    const value = optionalText(form.get(field), max);
    if (value === undefined) redirect(withStatus(back, "invalid"));
    payload[field] = value;
  }
  if (form.has("expected_date")) {
    const value = text(form, "expected_date");
    if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value))
      redirect(withStatus(back, "invalid"));
    payload.expected_date = value || null;
  }
  const working = Boolean(payload.diagnosis || payload.repair_details);
  await run(back, "update_repair_job", { target, payload }, "job_saved", {
    startsWork: working ? target : undefined,
  });
}

export async function setJobStatus(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace");
  const back = backPath(form, jobPath(target));
  const status = text(form, "new_status");
  const note = optionalText(form.get("note"), 500);
  if (!/^[a-z_]{3,20}$/.test(status) || note === undefined)
    redirect(withStatus(back, "invalid"));
  // «تم الإصلاح» straight from «تم الاستلام»: pass through «قيد الصيانة».
  if (status === "repaired") {
    const { supabase } = await requireEmployee(true);
    await startWorkIfReceived(supabase, target);
  }
  await run(
    back,
    "set_repair_status",
    { target, new_status: status, note, key: key(form) },
    "status_saved",
  );
}

export async function rescheduleVisit(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace");
  const back = backPath(form, jobPath(target));
  const date = text(form, "appointment_date");
  const start = text(form, "window_start");
  const end = text(form, "window_end");
  const reason = optionalText(form.get("reason"), 500);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^\d{2}:\d{2}$/.test(start) ||
    !/^\d{2}:\d{2}$/.test(end)
  )
    redirect(withStatus(back, "appointment_required"));
  if (!reason) redirect(withStatus(back, "reason_required"));
  await run(
    back,
    "reschedule_home_visit",
    {
      target,
      new_date: date,
      new_start: start,
      new_end: end,
      reason,
      key: key(form),
    },
    "rescheduled",
  );
}

export async function transferToWorkshop(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace");
  const back = jobPath(target);
  const note = optionalText(form.get("note"), 500);
  if (note === undefined) redirect(withStatus(back, "invalid"));
  const { supabase } = await requireEmployee(true);
  const { data, error } = await supabase.rpc("transfer_to_workshop", {
    target,
    note,
    key: key(form),
  });
  revalidatePath("/workspace", "layout");
  redirect(
    error
      ? withStatus(back, databaseErrorCode(error))
      : withStatus(jobPath(data as string), "transferred"),
  );
}

export async function assignTechnician(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace");
  const back = backPath(form, jobPath(target));
  const technician = uuidField(form, "technician_id");
  const role = text(form, "assignment_role") === "helper" ? "helper" : "main";
  if (!technician) redirect(withStatus(back, "invalid_technician"));
  await run(
    back,
    "assign_technician",
    { target, technician, assignment_role: role, key: key(form) },
    "assigned",
  );
}

export async function removeTechnician(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace");
  const back = backPath(form, jobPath(target));
  const technician = uuidField(form, "technician_id");
  const reason = optionalText(form.get("reason"), 500);
  if (!technician || reason === undefined)
    redirect(withStatus(back, "invalid"));
  await run(
    back,
    "remove_technician",
    { target, technician, reason },
    "unassigned",
  );
}

export async function rejectAssignment(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace");
  const reason = optionalText(form.get("reason"), 500);
  if (!reason) redirect(withStatus(jobPath(target), "reason_required"));
  await run(
    "/workspace/tasks",
    "reject_assignment",
    { target, reason },
    "rejected_ok",
  );
}

export async function saveRepairPrice(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace");
  const back = backPath(form, jobPath(target));
  const payload: Record<string, unknown> = {};
  for (const field of ["labor_charge", "inspection_charge", "quoted_price"]) {
    if (!form.has(field)) continue;
    const raw = text(form, field);
    if (!raw && field === "quoted_price") continue;
    const value = money(form, field);
    if (value === null) redirect(withStatus(back, "invalid_amount"));
    payload[field] = value;
  }
  const note = optionalText(form.get("note"), 500);
  if (note === undefined) redirect(withStatus(back, "invalid"));
  payload.customer_agreed = form.get("customer_agreed") === "on";
  payload.note = note;
  await run(
    back,
    "save_repair_price",
    { target, payload, key: key(form) },
    "price_saved",
    { startsWork: target },
  );
}

// Parts -----------------------------------------------------------------------

export async function requestPart(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace");
  const back = backPath(form, jobPath(target, "parts"));
  const product = uuidField(form, "product_id");
  const quantity = money(form, "quantity", false);
  const note = optionalText(form.get("note"), 500);
  if (!product || quantity === null || note === undefined)
    redirect(withStatus(back, product ? "invalid_quantity" : "invalid"));
  await run(
    back,
    "request_repair_part",
    {
      target,
      payload: {
        product_id: product,
        quantity,
        note,
        technician_id: uuidField(form, "technician_id"),
      },
      key: key(form),
    },
    "part_requested",
    { startsWork: target },
  );
}

export async function issuePart(form: FormData) {
  const target = uuidField(form, "part_id");
  const back = backPath(form, "/workspace/maintenance/parts");
  if (!target) redirect(withStatus(back, "invalid"));
  const serials = parseSerials(form.get("serials"));
  await run(
    back,
    "issue_repair_part",
    {
      target_part: target,
      serials: serials.length ? serials : null,
      key: key(form),
    },
    "part_issued",
  );
}

export async function rejectPart(form: FormData) {
  const target = uuidField(form, "part_id");
  const back = backPath(form, "/workspace/maintenance/parts");
  const reason = optionalText(form.get("reason"), 500);
  if (!target) redirect(withStatus(back, "invalid"));
  if (!reason) redirect(withStatus(back, "reason_required"));
  await run(
    back,
    "reject_part_request",
    { target_part: target, reason },
    "part_rejected",
  );
}

export async function recordPartUsage(form: FormData) {
  const target = uuidField(form, "part_id");
  const back = backPath(form, "/workspace/tasks");
  if (!target) redirect(withStatus(back, "invalid"));
  const payload: Record<string, unknown> = {};
  for (const field of ["consumed", "return_pending", "damaged", "missing"]) {
    if (!form.has(field)) continue;
    const value = money(form, field) ?? (text(form, field) ? null : 0);
    if (value === null) redirect(withStatus(back, "invalid_quantity"));
    payload[field] = value;
  }
  const reason = optionalText(form.get("missing_reason"), 500);
  if (reason === undefined) redirect(withStatus(back, "invalid"));
  if (reason) payload.missing_reason = reason;
  await run(
    back,
    "record_part_usage",
    { target_part: target, payload, key: key(form) },
    "usage_saved",
  );
}

export async function confirmPartReturn(form: FormData) {
  const target = uuidField(form, "part_id");
  const back = backPath(form, "/workspace/maintenance/parts");
  const amount = money(form, "amount", false);
  if (!target || amount === null)
    redirect(withStatus(back, "invalid_quantity"));
  await run(
    back,
    "confirm_part_return",
    { target_part: target, amount, key: key(form) },
    "return_confirmed",
  );
}

export async function settleMissingPart(form: FormData) {
  const target = uuidField(form, "part_id");
  const back = backPath(form, "/workspace/maintenance/parts");
  const settlement = optionalText(form.get("settlement"), 500);
  if (!target) redirect(withStatus(back, "invalid"));
  if (!settlement) redirect(withStatus(back, "note_required"));
  await run(
    back,
    "settle_missing_part",
    { target_part: target, settlement },
    "missing_settled_ok",
  );
}

// Money -----------------------------------------------------------------------

export async function recordDeposit(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace");
  const back = backPath(form, jobPath(target, "money"));
  const amount = money(form, "amount", false);
  const payMethod = method(form);
  const reference = optionalText(form.get("reference"), 80);
  const note = optionalText(form.get("note"), 500);
  if (amount === null) redirect(withStatus(back, "invalid_amount"));
  if (!payMethod || reference === undefined || note === undefined)
    redirect(withStatus(back, "invalid_payment"));
  await run(
    back,
    "record_repair_deposit",
    {
      target,
      payload: { method: payMethod, amount, reference, note },
      key: key(form),
    },
    "deposit_saved",
  );
}

export async function collectDebt(form: FormData) {
  const target = uuidField(form, "invoice_id");
  const back = backPath(form, "/workspace/customers/debts");
  const amount = money(form, "amount", false);
  const payMethod = method(form);
  const reference = optionalText(form.get("reference"), 80);
  if (!target) redirect(withStatus(back, "invalid"));
  if (amount === null) redirect(withStatus(back, "invalid_amount"));
  if (!payMethod || reference === undefined)
    redirect(withStatus(back, "invalid_payment"));
  await run(
    back,
    "collect_repair_debt",
    {
      target_invoice: target,
      payload: { method: payMethod, amount, reference },
      key: key(form),
    },
    "payment_saved",
  );
}

export async function refundDeposit(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace");
  const back = backPath(form, jobPath(target, "money"));
  const amount = money(form, "amount", false);
  const payMethod = method(form);
  const note = optionalText(form.get("note"), 500);
  if (amount === null) redirect(withStatus(back, "invalid_amount"));
  if (!payMethod || note === undefined)
    redirect(withStatus(back, "invalid_payment"));
  if (!note) redirect(withStatus(back, "reason_required"));
  await run(
    back,
    "refund_repair_deposit",
    {
      target,
      payload: { method: payMethod, amount, note },
      key: key(form),
    },
    "refund_saved",
  );
}

export type BillResult =
  { ok: true; id: string } | { ok: false; status: string };

/**
 * Finalizes the repair invoice. The browser keeps the key until it succeeds,
 * so a retry after a lost response returns the same invoice.
 */
export async function finalizeBill(
  jobId: string,
  payload: unknown,
  operationKey: string,
): Promise<BillResult> {
  const { supabase } = await requireEmployee(true);
  const valid = validateBillPayload(payload);
  if (!valid || !isUuid(jobId) || !isUuid(operationKey))
    return { ok: false, status: "invalid" };
  if (repeatedSerialLine(valid.products))
    return { ok: false, status: "duplicate_serial" };
  const { data, error } = await supabase.rpc("finalize_repair_invoice", {
    target: jobId,
    payload: valid,
    key: operationKey,
  });
  if (error) return { ok: false, status: databaseErrorCode(error) };
  revalidatePath("/workspace", "layout");
  return { ok: true, id: data as string };
}

export async function deliverJob(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace");
  const note = optionalText(form.get("note"), 500);
  if (note === undefined) redirect(withStatus(jobPath(target), "invalid"));
  await run(
    jobPath(target),
    "deliver_repair",
    { target, note, key: key(form) },
    "delivered",
  );
}

export async function reopenJob(form: FormData) {
  const target = uuidField(form, "job_id");
  if (!target) redirect("/workspace");
  const reason = optionalText(form.get("reason"), 500);
  if (!reason) redirect(withStatus(jobPath(target), "reason_required"));
  await run(
    jobPath(target),
    "reopen_repair",
    { target, reason, key: key(form) },
    "reopened",
  );
}

// Lookups for the client forms --------------------------------------------------

export type ProductOption = {
  id: string;
  name: string;
  sku: string;
  serialized: boolean;
};

/** Active items by name or code, for part requests and product requests. */
export async function findItems(term: string): Promise<ProductOption[]> {
  const { supabase } = await requireEmployee();
  const search = typeof term === "string" ? term.trim().slice(0, 60) : "";
  if (search.length < 2) return [];
  // Forgiving match (typos, letter variants, any word order), best first.
  const { data } = await supabase.rpc("search_products", {
    term: search,
    max_rows: 10,
  });
  const rows = (data ?? []) as {
    id: string;
    name: string;
    variant_label: string | null;
    sku: string;
    serialized: boolean;
  }[];
  return rows.map((row) => ({
    id: row.id,
    name: row.variant_label ? `${row.name} ${row.variant_label}` : row.name,
    sku: row.sku,
    serialized: row.serialized,
  }));
}

export async function customerAddresses(customerId: string) {
  const { supabase } = await requireEmployee();
  if (!isUuid(customerId)) return [];
  const { data } = await supabase
    .from("customer_addresses")
    .select("id, label, address")
    .eq("customer_id", customerId)
    .eq("active", true)
    .order("created_at")
    .returns<{ id: string; label: string | null; address: string }[]>();
  return data ?? [];
}
