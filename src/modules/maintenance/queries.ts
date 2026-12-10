import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadStockLevels } from "@/modules/inventory/queries";

function data<T>(result: { data: T | null; error: unknown }, what: string): T {
  if (result.error)
    throw new Error(`Unable to load ${what}`, { cause: result.error });
  return result.data as T;
}

export type StaffMember = {
  id: string;
  display_name: string;
  role: string;
  active: boolean;
};

/** Colleagues' names and roles; empty for people who may not list them. */
export async function loadStaff(supabase: SupabaseClient) {
  const { data: rows, error } = await supabase.rpc("repair_staff");
  const staff = new Map<string, StaffMember>();
  if (error) return staff;
  for (const row of (rows ?? []) as StaffMember[]) staff.set(row.id, row);
  return staff;
}

export function technicians(staff: Map<string, StaffMember>) {
  return [...staff.values()].filter(
    (member) => member.active && member.role === "technician",
  );
}

export function nameOf(
  staff: Map<string, StaffMember>,
  id: string | null | undefined,
) {
  return (id && staff.get(id)?.display_name) ?? "—";
}

export type Job = {
  id: string;
  number: number;
  kind: "workshop" | "home";
  status: string;
  customer_id: string;
  address_id: string | null;
  address_text: string | null;
  device_type: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  specs: string | null;
  problem: string;
  appointment_date: string | null;
  window_start: string | null;
  window_end: string | null;
  expected_date: string | null;
  diagnosis: string | null;
  repair_details: string | null;
  labor_charge: number;
  inspection_charge: number;
  quoted_price: number | null;
  round: number;
  outcome_reason: string | null;
  origin_job_id: string | null;
  transferred_job_id: string | null;
  main_technician_id: string | null;
  warranty_days: number | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  customer: { name: string; phone: string } | null;
};

const jobColumns =
  "id, number, kind, status, customer_id, address_id, address_text, device_type, brand, model, serial_number, specs, problem, appointment_date, window_start, window_end, expected_date, diagnosis, repair_details, labor_charge, inspection_charge, quoted_price, round, outcome_reason, origin_job_id, transferred_job_id, main_technician_id, warranty_days, created_by, created_at, updated_at, customer:customers(name, phone)";

export type JobFilter = {
  kind?: "workshop" | "home";
  statuses?: string[];
  customer?: string;
  ids?: string[];
  limit?: number;
};

/** Jobs the employee may read (row security limits technicians to their own). */
export async function loadJobs(supabase: SupabaseClient, filter: JobFilter) {
  let query = supabase.from("repair_jobs").select(jobColumns);
  if (filter.kind) query = query.eq("kind", filter.kind);
  if (filter.statuses) query = query.in("status", filter.statuses);
  if (filter.customer) query = query.eq("customer_id", filter.customer);
  if (filter.ids) query = query.in("id", filter.ids);
  const ordered =
    filter.kind === "home"
      ? query
          .order("appointment_date", { ascending: true })
          .order("window_start", { ascending: true })
      : query.order("created_at", { ascending: false });
  return data(
    await ordered.limit(filter.limit ?? 200).returns<Job[]>(),
    "repair jobs",
  );
}

export type Assignment = {
  id: number;
  technician_id: string;
  role: "main" | "helper";
  status: "active" | "rejected" | "removed";
  assigned_by: string | null;
  assigned_at: string;
  ended_by: string | null;
  ended_at: string | null;
  end_reason: string | null;
};

export type JobEvent = {
  id: number;
  kind: string;
  from_status: string | null;
  to_status: string | null;
  note: string | null;
  detail: Record<string, unknown>;
  actor_id: string | null;
  occurred_at: string;
};

export type Part = {
  id: string;
  job_id: string;
  technician_id: string;
  product_id: string;
  status: "requested" | "issued" | "rejected";
  quantity_requested: number;
  quantity_issued: number;
  consumed: number;
  returned: number;
  return_pending: number;
  damaged: number;
  missing: number;
  missing_reason: string | null;
  missing_settled_at: string | null;
  missing_settlement: string | null;
  unit_price: number | null;
  invoice_id: string | null;
  note: string | null;
  requested_at: string;
  rejected_reason: string | null;
  product: {
    name: string;
    variant_label: string | null;
    serialized: boolean;
  } | null;
};

const partColumns =
  "id, job_id, technician_id, product_id, status, quantity_requested, quantity_issued, consumed, returned, return_pending, damaged, missing, missing_reason, missing_settled_at, missing_settlement, unit_price, invoice_id, note, requested_at, rejected_reason, product:products(name, variant_label, serialized)";

export function partName(part: Pick<Part, "product">) {
  return part.product
    ? `${part.product.name}${part.product.variant_label ? ` ${part.product.variant_label}` : ""}`
    : "—";
}

export type RepairPayment = {
  id: string;
  job_id: string;
  kind: "deposit" | "payment" | "refund";
  invoice_id: string | null;
  applied_invoice_id: string | null;
  method: string;
  account: string;
  amount: number;
  reference: string | null;
  note: string | null;
  collected_by: string | null;
  created_at: string;
};

export type InvoiceBalance = {
  invoice_id: string;
  job_id: string;
  customer_id: string;
  number: number;
  total: number;
  products_total: number;
  repair_total: number;
  created_at: string;
  paid: number;
  balance: number;
};

export async function loadJob(supabase: SupabaseClient, id: string) {
  const job = data(
    await supabase
      .from("repair_jobs")
      .select(jobColumns)
      .eq("id", id)
      .maybeSingle<Job>(),
    "repair job",
  );
  if (!job) return null;
  const family = [id, ...(job.origin_job_id ? [job.origin_job_id] : [])];
  const [assignments, events, parts, payments, invoices, rounds] =
    await Promise.all([
      supabase
        .from("repair_assignments")
        .select(
          "id, technician_id, role, status, assigned_by, assigned_at, ended_by, ended_at, end_reason",
        )
        .eq("job_id", id)
        .order("id")
        .returns<Assignment[]>(),
      supabase
        .from("repair_job_events")
        .select(
          "id, kind, from_status, to_status, note, detail, actor_id, occurred_at",
        )
        .eq("job_id", id)
        .order("id", { ascending: false })
        .returns<JobEvent[]>(),
      supabase
        .from("repair_parts")
        .select(partColumns)
        .in("job_id", family)
        .order("requested_at")
        .returns<Part[]>(),
      supabase
        .from("repair_payments")
        .select(
          "id, job_id, kind, invoice_id, applied_invoice_id, method, account, amount, reference, note, collected_by, created_at",
        )
        .in("job_id", family)
        .order("created_at")
        .returns<RepairPayment[]>(),
      supabase
        .from("repair_invoice_balances")
        .select(
          "invoice_id, job_id, customer_id, number, total, products_total, repair_total, created_at, paid, balance",
        )
        .eq("job_id", id)
        .order("created_at")
        .returns<InvoiceBalance[]>(),
      supabase
        .from("repair_invoices")
        .select("id, job_round")
        .eq("job_id", id)
        .returns<{ id: string; job_round: number }[]>(),
    ]);
  return {
    job,
    assignments: data(assignments, "assignments"),
    events: data(events, "job events"),
    parts: data(parts, "parts"),
    payments: data(payments, "repair payments"),
    invoices: data(invoices, "repair invoices"),
    /** This round's invoice, if the cashier made it. */
    currentInvoiceId:
      data(rounds, "invoice rounds").find(
        (entry) => entry.job_round === job.round,
      )?.id ?? null,
  };
}

/** Deposits taken and not yet used by an invoice, net of refunds. */
export function openDeposits(payments: RepairPayment[]) {
  return payments
    .filter(
      (payment) =>
        (payment.kind === "deposit" || payment.kind === "refund") &&
        !payment.applied_invoice_id,
    )
    .reduce(
      (sum, payment) =>
        sum + (payment.kind === "refund" ? -1 : 1) * Number(payment.amount),
      0,
    );
}

/** Labor, inspection and consumed parts not billed yet. */
export function jobEstimate(job: Job, parts: Part[]) {
  return (
    Number(job.labor_charge) +
    Number(job.inspection_charge) +
    parts
      .filter((part) => part.status === "issued" && !part.invoice_id)
      .reduce(
        (sum, part) =>
          sum +
          Math.round(
            Number(part.consumed) * Number(part.unit_price ?? 0) * 100,
          ) /
            100,
        0,
      )
  );
}

export async function loadParts(
  supabase: SupabaseClient,
  filter: { statuses?: string[]; technician?: string },
) {
  let query = supabase.from("repair_parts").select(partColumns);
  if (filter.statuses) query = query.in("status", filter.statuses);
  if (filter.technician) query = query.eq("technician_id", filter.technician);
  return data(
    await query
      .order("requested_at", { ascending: false })
      .limit(300)
      .returns<Part[]>(),
    "parts",
  );
}

export type RepairInvoice = {
  id: string;
  number: number;
  job_id: string;
  job_round: number;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  cashier_name: string;
  products_total: number;
  repair_gross: number;
  discount: number;
  repair_total: number;
  total: number;
  cash_tendered: number;
  change_due: number;
  note: string | null;
  warranty_days: number;
  created_at: string;
};

export type RepairInvoiceLine = {
  id: number;
  line_no: number;
  kind: "product" | "part" | "labor" | "inspection";
  description: string;
  unit_name: string | null;
  quantity: number;
  unit_price: number;
  amount: number;
  serials: string[];
};

export async function loadRepairInvoice(supabase: SupabaseClient, id: string) {
  const invoice = data(
    await supabase
      .from("repair_invoices")
      .select(
        "id, number, job_id, job_round, customer_id, customer_name, customer_phone, cashier_name, products_total, repair_gross, discount, repair_total, total, cash_tendered, change_due, note, warranty_days, created_at",
      )
      .eq("id", id)
      .maybeSingle<RepairInvoice>(),
    "repair invoice",
  );
  if (!invoice) return null;
  const [lines, balance, payments, job] = await Promise.all([
    supabase
      .from("repair_invoice_lines")
      .select(
        "id, line_no, kind, description, unit_name, quantity, unit_price, amount, serials",
      )
      .eq("invoice_id", id)
      .order("line_no")
      .returns<RepairInvoiceLine[]>(),
    supabase
      .from("repair_invoice_balances")
      .select("paid, balance")
      .eq("invoice_id", id)
      .single<{ paid: number; balance: number }>(),
    supabase
      .from("repair_payments")
      .select(
        "id, job_id, kind, invoice_id, applied_invoice_id, method, account, amount, reference, note, collected_by, created_at",
      )
      .or(`invoice_id.eq.${id},applied_invoice_id.eq.${id}`)
      .order("created_at")
      .returns<RepairPayment[]>(),
    supabase
      .from("repair_jobs")
      .select("number, kind, device_type")
      .eq("id", invoice.job_id)
      .maybeSingle<{ number: number; kind: string; device_type: string }>(),
  ]);
  return {
    invoice,
    lines: data(lines, "invoice lines"),
    balance: data(balance, "invoice balance"),
    payments: data(payments, "invoice payments"),
    job: job.data,
  };
}

export type CustomerDebt = {
  customer_id: string;
  name: string;
  phone: string;
  balance: number;
  invoices: number;
};

export async function loadCustomerDebts(supabase: SupabaseClient) {
  const { data: rows, error } = await supabase.rpc("customer_debts");
  if (error) return [] as CustomerDebt[];
  return (rows ?? []) as CustomerDebt[];
}

export async function loadFees(supabase: SupabaseClient) {
  return data(
    await supabase
      .from("shop_settings")
      .select(
        "workshop_inspection_fee, home_inspection_fee, repair_warranty_days",
      )
      .eq("id", 1)
      .single<{
        workshop_inspection_fee: number;
        home_inspection_fee: number;
        repair_warranty_days: number;
      }>(),
    "fees",
  );
}

export type Customer = {
  id: string;
  name: string;
  phone: string;
  notes: string | null;
  created_at: string;
};

export type Address = {
  id: string;
  label: string | null;
  address: string;
  active: boolean;
};

export async function loadCustomer(supabase: SupabaseClient, id: string) {
  const customer = data(
    await supabase
      .from("customers")
      .select("id, name, phone, notes, created_at")
      .eq("id", id)
      .maybeSingle<Customer>(),
    "customer",
  );
  if (!customer) return null;
  const [addresses, samePhone] = await Promise.all([
    supabase
      .from("customer_addresses")
      .select("id, label, address, active")
      .eq("customer_id", id)
      .eq("active", true)
      .order("created_at")
      .returns<Address[]>(),
    supabase
      .from("customers")
      .select("id, name, phone, notes, created_at")
      .eq("phone", customer.phone)
      .neq("id", id)
      .limit(5)
      .returns<Customer[]>(),
  ]);
  return {
    customer,
    addresses: data(addresses, "addresses"),
    samePhone: data(samePhone, "same phone customers"),
  };
}

export type Complaint = {
  id: string;
  number: number;
  customer_id: string;
  job_id: string | null;
  details: string;
  status: "open" | "in_progress" | "resolved";
  resolution: string | null;
  created_at: string;
  created_by: string | null;
  customer: { name: string; phone: string } | null;
};

export async function loadComplaints(
  supabase: SupabaseClient,
  filter: { customer?: string; open?: boolean },
) {
  let query = supabase
    .from("customer_complaints")
    .select(
      "id, number, customer_id, job_id, details, status, resolution, created_at, created_by, customer:customers(name, phone)",
    );
  if (filter.customer) query = query.eq("customer_id", filter.customer);
  if (filter.open) query = query.neq("status", "resolved");
  return data(
    await query
      .order("created_at", { ascending: false })
      .limit(200)
      .returns<Complaint[]>(),
    "complaints",
  );
}

export type ProductRequest = {
  id: string;
  customer_id: string;
  product_id: string | null;
  description: string;
  quantity: number;
  note: string | null;
  status: "waiting" | "done" | "cancelled";
  created_at: string;
  close_note: string | null;
  customer: { name: string; phone: string } | null;
};

export async function loadProductRequests(
  supabase: SupabaseClient,
  filter: { customer?: string; waiting?: boolean },
) {
  let query = supabase
    .from("product_requests")
    .select(
      "id, customer_id, product_id, description, quantity, note, status, created_at, close_note, customer:customers(name, phone)",
    );
  if (filter.customer) query = query.eq("customer_id", filter.customer);
  if (filter.waiting) query = query.eq("status", "waiting");
  return data(
    await query
      .order("created_at", { ascending: false })
      .limit(200)
      .returns<ProductRequest[]>(),
    "product requests",
  );
}

/** Requested items that are in stock now: the «وصل» flag. */
export async function arrivedProducts(
  supabase: SupabaseClient,
  requests: ProductRequest[],
) {
  const ids = [
    ...new Set(
      requests
        .filter((request) => request.status === "waiting" && request.product_id)
        .map((request) => request.product_id as string),
    ),
  ];
  const arrived = new Set<string>();
  if (ids.length === 0) return arrived;
  const levels = await loadStockLevels(supabase);
  for (const id of ids)
    if (Number(levels.get(id)?.available ?? 0) > 0) arrived.add(id);
  return arrived;
}
