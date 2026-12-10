import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Handover = {
  id: string;
  number: number;
  technician_id: string;
  technician_name: string;
  amount_declared: number;
  amount_received: number | null;
  status: string;
  note: string | null;
  close_note: string | null;
  created_at: string;
  closed_at: string | null;
  closed_by_name: string | null;
};

const handoverColumns =
  "id, number, technician_id, technician_name, amount_declared, amount_received, status, note, close_note, created_at, closed_at, closed_by_name";

/** Handovers the employee may read: their own, or all for a receiver. */
export async function loadHandovers(
  supabase: SupabaseClient,
  options: { status?: string; technician?: string; limit?: number } = {},
) {
  let query = supabase
    .from("custody_handovers")
    .select(handoverColumns)
    .order("created_at", { ascending: false })
    .limit(options.limit ?? 30);
  if (options.status) query = query.eq("status", options.status);
  if (options.technician) query = query.eq("technician_id", options.technician);
  const { data, error } = await query.returns<Handover[]>();
  if (error) throw new Error("Unable to load handovers");
  return data ?? [];
}

export async function pendingHandoverCount(supabase: SupabaseClient) {
  const { count } = await supabase
    .from("custody_handovers")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  return count ?? 0;
}

export type StaffName = {
  id: string;
  display_name: string;
  role: string;
  active: boolean;
};

export async function loadStaffNames(supabase: SupabaseClient) {
  const { data, error } = await supabase.rpc("staff_names");
  if (error) return [] as StaffName[];
  return (data ?? []) as StaffName[];
}

export type Expense = {
  id: string;
  number: number;
  amount: number;
  description: string;
  method: string;
  expense_date: string;
  employee_id: string;
  created_at: string;
};

export async function loadExpenses(supabase: SupabaseClient, limit = 20) {
  const { data, error } = await supabase
    .from("expenses")
    .select(
      "id, number, amount, description, method, expense_date, employee_id, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<Expense[]>();
  if (error) throw new Error("Unable to load expenses");
  return data ?? [];
}

export type OwnerTransaction = {
  id: string;
  kind: "deposit" | "withdrawal";
  amount: number;
  account: string;
  note: string | null;
  created_by: string;
  created_at: string;
};

export async function loadOwnerTransactions(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("owner_transactions")
    .select("id, kind, amount, account, note, created_by, created_at")
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<OwnerTransaction[]>();
  if (error) throw new Error("Unable to load owner money");
  return data ?? [];
}

export type ReturnEntry = {
  id: string;
  number: number;
  refund_amount: number;
  refund_method: string;
  method_differs: boolean;
  late: boolean;
  reason: string | null;
  created_by_name: string;
  created_at: string;
  sales_return_lines: {
    invoice_line_id: number;
    quantity: number;
    condition: string;
    refund_amount: number;
  }[];
};

export type WarrantyEntry = {
  id: string;
  number: number;
  invoice_line_id: number;
  quantity: number;
  outcome: string;
  refund_amount: number;
  refund_method: string | null;
  fault: string;
  created_by_name: string;
  created_at: string;
};

export type Returnable = {
  line_id: number;
  units_out: number;
  serials_out: string[];
};

/** Returns and warranty claims on one sales invoice, and what can still come back. */
export async function loadAfterSale(
  supabase: SupabaseClient,
  invoiceId: string,
  productIds: string[],
) {
  const [returns, claims, returnable, products] = await Promise.all([
    supabase
      .from("sales_returns")
      .select(
        "id, number, refund_amount, refund_method, method_differs, late, reason, created_by_name, created_at, sales_return_lines (invoice_line_id, quantity, condition, refund_amount)",
      )
      .eq("invoice_id", invoiceId)
      .order("created_at")
      .returns<ReturnEntry[]>(),
    supabase
      .from("warranty_replacements")
      .select(
        "id, number, invoice_line_id, quantity, outcome, refund_amount, refund_method, fault, created_by_name, created_at",
      )
      .eq("invoice_id", invoiceId)
      .order("created_at")
      .returns<WarrantyEntry[]>(),
    supabase.rpc("returnable_lines", { target_invoice: invoiceId }),
    productIds.length
      ? supabase
          .from("products")
          .select("id, warranty_days")
          .in("id", productIds)
          .returns<{ id: string; warranty_days: number | null }[]>()
      : { data: [], error: null },
  ]);
  if (returns.error || claims.error || products.error)
    throw new Error("Unable to load returns");
  return {
    returns: returns.data ?? [],
    claims: claims.data ?? [],
    returnable: new Map(
      ((returnable.data ?? []) as Returnable[]).map((row) => [
        Number(row.line_id),
        { unitsOut: Number(row.units_out), serials: row.serials_out ?? [] },
      ]),
    ),
    warrantyDays: new Map(
      (products.data ?? []).map((row) => [row.id, row.warranty_days ?? 0]),
    ),
  };
}
