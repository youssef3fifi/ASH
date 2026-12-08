import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PaymentMethod, PosProduct } from "./cart";

function data<T>(result: { data: T | null; error: unknown }, what: string): T {
  if (result.error)
    throw new Error(`Unable to load ${what}`, { cause: result.error });
  return result.data as T;
}

export type Shift = {
  id: string;
  number: number;
  cashier_id: string;
  opened_at: string;
  opening_counted: number;
  closed_at: string | null;
  closing_counted: number | null;
};

const shiftColumns =
  "id, number, cashier_id, opened_at, opening_counted, closed_at, closing_counted";

export async function loadOpenShift(
  supabase: SupabaseClient,
  employee: string,
) {
  return data(
    await supabase
      .from("cash_shifts")
      .select(shiftColumns)
      .eq("cashier_id", employee)
      .is("closed_at", null)
      .maybeSingle<Shift>(),
    "open shift",
  );
}

export type ShopSettings = {
  shop_name: string;
  phone: string | null;
  address: string | null;
  receipt_width: 58 | 80;
  receipt_footer: string | null;
};

export async function loadShopSettings(supabase: SupabaseClient) {
  return data(
    await supabase
      .from("shop_settings")
      .select("shop_name, phone, address, receipt_width, receipt_footer")
      .eq("id", 1)
      .single<ShopSettings>(),
    "shop settings",
  );
}

export type PriceListOption = { id: number; code: string | null; name: string };

/** Active price lists, retail first: every new sale starts on it. */
export async function loadPriceLists(supabase: SupabaseClient) {
  const lists = data(
    await supabase
      .from("price_lists")
      .select("id, code, name, sort_order")
      .eq("active", true)
      .order("sort_order")
      .returns<(PriceListOption & { sort_order: number })[]>(),
    "price lists",
  );
  return [...lists].sort(
    (a, b) =>
      Number(b.code === "retail") - Number(a.code === "retail") ||
      a.sort_order - b.sort_order,
  );
}

export type Invoice = {
  id: string;
  number: number;
  shift_id: string;
  cashier_id: string;
  cashier_name: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  price_list_id: number | null;
  status: "final" | "cancelled";
  items_total: number;
  discount: number;
  total: number;
  cash_tendered: number;
  change_due: number;
  internal_note: string | null;
  customer_note: string | null;
  revision: number;
  created_at: string;
  updated_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
};

export type InvoiceLine = {
  id: number;
  revision: number;
  line_no: number;
  kind: "product" | "service";
  product_id: string | null;
  unit_id: number | null;
  description: string;
  sku: string | null;
  unit_name: string | null;
  quantity: number;
  list_price: number | null;
  unit_price: number;
  line_discount: number;
  net_amount: number;
  discount_share: number;
  final_amount: number;
  below_minimum: boolean;
  serials: string[];
};

export type InvoicePayment = {
  revision: number;
  method: PaymentMethod;
  account: string;
  amount: number;
  tendered: number | null;
};

export type InvoiceRevision = {
  id: number;
  revision: number;
  action: "edit" | "cancel";
  reason: string | null;
  changed_at: string;
  changed_by: string | null;
  before: { total?: number };
  after: { total?: number };
};

const invoiceColumns =
  "id, number, shift_id, cashier_id, cashier_name, customer_id, customer_name, customer_phone, price_list_id, status, items_total, discount, total, cash_tendered, change_due, internal_note, customer_note, revision, created_at, updated_at, cancelled_at, cancel_reason";

/** An invoice with the lines and payments of its live revision. */
export async function loadInvoice(supabase: SupabaseClient, id: string) {
  const invoice = data(
    await supabase
      .from("sales_invoices")
      .select(invoiceColumns)
      .eq("id", id)
      .maybeSingle<Invoice>(),
    "invoice",
  );
  if (!invoice) return null;
  const [lines, payments] = await Promise.all([
    supabase
      .from("sales_invoice_lines")
      .select(
        "id, revision, line_no, kind, product_id, unit_id, description, sku, unit_name, quantity, list_price, unit_price, line_discount, net_amount, discount_share, final_amount, below_minimum, serials",
      )
      .eq("invoice_id", id)
      .eq("revision", invoice.revision)
      .order("line_no")
      .returns<InvoiceLine[]>(),
    supabase
      .from("sales_payments")
      .select("revision, method, account, amount, tendered")
      .eq("invoice_id", id)
      .eq("revision", invoice.revision)
      .order("id")
      .returns<InvoicePayment[]>(),
  ]);
  return {
    invoice,
    lines: data(lines, "invoice lines"),
    payments: data(payments, "invoice payments"),
  };
}

export async function loadRevisions(supabase: SupabaseClient, id: string) {
  return data(
    await supabase
      .from("sales_invoice_revisions")
      .select(
        "id, revision, action, reason, changed_at, changed_by, before, after",
      )
      .eq("invoice_id", id)
      .order("id", { ascending: false })
      .returns<InvoiceRevision[]>(),
    "invoice revisions",
  );
}

export type InvoiceRow = Pick<
  Invoice,
  | "id"
  | "number"
  | "shift_id"
  | "cashier_name"
  | "customer_name"
  | "status"
  | "total"
  | "created_at"
>;

/** Newest invoices the employee may read (row security filters them). */
export async function loadInvoices(
  supabase: SupabaseClient,
  filters: { shiftId?: string; search?: number | null; limit?: number },
) {
  let query = supabase
    .from("sales_invoices")
    .select(
      "id, number, shift_id, cashier_name, customer_name, status, total, created_at",
    )
    .order("number", { ascending: false })
    .limit(filters.limit ?? 100);
  if (filters.shiftId) query = query.eq("shift_id", filters.shiftId);
  if (filters.search) query = query.eq("number", filters.search);
  return data(await query.returns<InvoiceRow[]>(), "invoices");
}

/** Totals of one shift's live invoices per payment method. */
export async function shiftSummary(supabase: SupabaseClient, shiftId: string) {
  const invoices = data(
    await supabase
      .from("sales_invoices")
      .select("id, revision, status, total")
      .eq("shift_id", shiftId)
      .returns<
        { id: string; revision: number; status: string; total: number }[]
      >(),
    "shift invoices",
  );
  const live = invoices.filter((invoice) => invoice.status === "final");
  const ids = live.map((invoice) => invoice.id);
  const payments = ids.length
    ? data(
        await supabase
          .from("sales_payments")
          .select("invoice_id, revision, method, amount")
          .in("invoice_id", ids)
          .returns<
            {
              invoice_id: string;
              revision: number;
              method: PaymentMethod;
              amount: number;
            }[]
          >(),
        "shift payments",
      )
    : [];
  const revisionOf = new Map(
    live.map((invoice) => [invoice.id, invoice.revision]),
  );
  const byMethod = new Map<PaymentMethod, number>();
  for (const payment of payments) {
    if (revisionOf.get(payment.invoice_id) !== payment.revision) continue;
    byMethod.set(
      payment.method,
      (byMethod.get(payment.method) ?? 0) + Number(payment.amount),
    );
  }
  return {
    count: live.length,
    cancelled: invoices.length - live.length,
    total: live.reduce((sum, invoice) => sum + Number(invoice.total), 0),
    byMethod,
  };
}

type ProductRow = {
  id: string;
  name: string;
  variant_label: string | null;
  sku: string;
  serialized: boolean;
  base_unit_id: number;
  min_price: number | null;
  category_id: string | null;
};

const productColumns =
  "id, name, variant_label, sku, serialized, base_unit_id, min_price, category_id";

function chunks<T>(items: T[], size = 100) {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size)
    out.push(items.slice(index, index + size));
  return out;
}

/** Units, prices and stock for product rows, in the product search's shape. */
async function toPosProducts(
  supabase: SupabaseClient,
  rows: ProductRow[],
): Promise<PosProduct[]> {
  if (rows.length === 0) return [];
  const groups = chunks(rows.map((row) => row.id));
  const [units, prices, levels] = await Promise.all([
    Promise.all(
      groups.map(async (ids) =>
        data(
          await supabase
            .from("product_units")
            .select("product_id, unit_id, factor, units(name, fractional)")
            .in("product_id", ids)
            .returns<
              {
                product_id: string;
                unit_id: number;
                factor: number;
                units: { name: string; fractional: boolean } | null;
              }[]
            >(),
          "units",
        ),
      ),
    ),
    Promise.all(
      groups.map(async (ids) =>
        data(
          await supabase
            .from("product_prices")
            .select("product_id, price_list_id, price")
            .in("product_id", ids)
            .returns<
              { product_id: string; price_list_id: number; price: number }[]
            >(),
          "prices",
        ),
      ),
    ),
    supabase.rpc("stock_levels"),
  ]);
  const available = new Map(
    data<{ product_id: string; available: number }[]>(
      levels,
      "stock levels",
    ).map((level) => [level.product_id, Number(level.available)]),
  );
  const unitsOf = new Map<string, PosProduct["units"]>();
  for (const unit of units.flat()) {
    const list = unitsOf.get(unit.product_id) ?? [];
    list.push({
      unit_id: unit.unit_id,
      name: unit.units?.name ?? "",
      factor: Number(unit.factor),
      fractional: unit.units?.fractional ?? false,
    });
    unitsOf.set(unit.product_id, list);
  }
  const pricesOf = new Map<string, Record<string, number>>();
  for (const price of prices.flat()) {
    const record = pricesOf.get(price.product_id) ?? {};
    record[String(price.price_list_id)] = Number(price.price);
    pricesOf.set(price.product_id, record);
  }
  return rows.map((product) => ({
    id: product.id,
    name: product.variant_label
      ? `${product.name} ${product.variant_label}`
      : product.name,
    sku: product.sku,
    serialized: product.serialized,
    base_unit_id: product.base_unit_id,
    min_price: product.min_price === null ? null : Number(product.min_price),
    exact: true,
    scanned_unit_id: null,
    available: available.get(product.id) ?? 0,
    category_id: product.category_id,
    units: (unitsOf.get(product.id) ?? []).sort((a, b) => a.factor - b.factor),
    prices: pricesOf.get(product.id) ?? {},
  }));
}

/**
 * Item details for reopening an invoice in the cashier screen, in the same
 * shape the product search returns.
 */
export async function loadPosProducts(
  supabase: SupabaseClient,
  ids: string[],
): Promise<PosProduct[]> {
  if (ids.length === 0) return [];
  const rows = await Promise.all(
    chunks(ids).map(async (group) =>
      data(
        await supabase
          .from("products")
          .select(productColumns)
          .in("id", group)
          .returns<ProductRow[]>(),
        "products",
      ),
    ),
  );
  return toPosProducts(supabase, rows.flat());
}

/** How many items the sale screen shows as cards; search reaches the rest. */
export const catalogLimit = 300;

/** Active items for the sale screen's cards, in stock first, then by name. */
export async function loadSaleCatalog(supabase: SupabaseClient) {
  const [rows, categories] = await Promise.all([
    supabase
      .from("products")
      .select(productColumns)
      .eq("active", true)
      .order("name")
      .limit(catalogLimit + 1)
      .returns<ProductRow[]>(),
    supabase
      .from("categories")
      .select("id, name")
      .eq("active", true)
      .is("parent_id", null)
      .order("name")
      .returns<{ id: string; name: string }[]>(),
  ]);
  const all = data(rows, "products");
  const products = await toPosProducts(supabase, all.slice(0, catalogLimit));
  products.sort(
    (a, b) =>
      Number(b.available > 0) - Number(a.available > 0) ||
      a.name.localeCompare(b.name, "ar"),
  );
  const used = new Set(products.map((product) => product.category_id));
  return {
    products,
    truncated: all.length > catalogLimit,
    categories: data(categories, "categories").filter((category) =>
      used.has(category.id),
    ),
  };
}

/** Display names for employee ids, for audit lists. */
export async function employeeNames(
  supabase: SupabaseClient,
  ids: (string | null)[],
) {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  const names = new Map<string, string>();
  if (wanted.length === 0) return names;
  const result = await supabase
    .from("employees")
    .select("id, display_name")
    .in("id", wanted)
    .returns<{ id: string; display_name: string }[]>();
  for (const row of data(result, "employee names"))
    names.set(row.id, row.display_name);
  return names;
}
