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
  smallId,
} from "@/modules/inventory/parse";
import { importRows, readSpreadsheet } from "@/modules/inventory/import";

const inventoryPath = "/workspace/inventory";

function withStatus(path: string, status: string) {
  return `${path}${path.includes("?") ? "&" : "?"}status=${status}`;
}

function finish(
  path: string,
  error: { message?: string } | null,
  success = "saved",
): never {
  redirect(withStatus(path, error ? databaseErrorCode(error) : success));
}

function productPath(id: string) {
  return `${inventoryPath}/products/${id}`;
}

function key(form: FormData) {
  const value = form.get("key");
  return isUuid(value) ? value : null;
}

// Catalog -------------------------------------------------------------------

export async function saveCategory(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const path = `${inventoryPath}/settings`;
  const id = form.get("id");
  const parent = form.get("parent");
  const name = optionalText(form.get("name"), 80);
  if (!name || (id && !isUuid(id)) || (parent && !isUuid(parent)))
    redirect(withStatus(path, "invalid"));
  const { error } = await supabase.rpc("save_category", {
    category_id: id || null,
    new_parent_id: parent || null,
    new_name: name,
    new_active: form.get("active") !== "false",
  });
  finish(path, error);
}

export async function saveUnit(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const path = `${inventoryPath}/settings`;
  const name = optionalText(form.get("name"), 30);
  if (!name) redirect(withStatus(path, "invalid"));
  const { error } = await supabase.rpc("save_unit", {
    new_name: name,
    new_fractional: form.get("fractional") === "on",
  });
  finish(path, error);
}

export async function savePriceList(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const path = `${inventoryPath}/settings`;
  const id = form.get("id");
  const name = optionalText(form.get("name"), 40);
  if (!name || (id && !smallId(id))) redirect(withStatus(path, "invalid"));
  const { error } = await supabase.rpc("save_price_list", {
    list_id: id ? smallId(id) : null,
    new_name: name,
    new_active: form.get("active") !== "false",
  });
  finish(path, error);
}

/** Builds the save_product payload from the product form. */
function productPayload(form: FormData) {
  const id = form.get("id");
  const name = optionalText(form.get("name"), 160);
  const sku = optionalText(form.get("sku"), 40);
  const brand = optionalText(form.get("brand"), 80);
  const manufacturer = optionalText(form.get("manufacturer"), 80);
  const category = form.get("category");
  const baseUnit = smallId(form.get("base_unit"));
  if (
    !name ||
    sku === undefined ||
    brand === undefined ||
    manufacturer === undefined ||
    !baseUnit ||
    (id && !isUuid(id)) ||
    (category && !isUuid(category)) ||
    (sku && !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,39}$/.test(sku))
  )
    return null;

  const optionalAmount = (field: string, decimals = 2) => {
    const raw = form.get(field);
    if (typeof raw !== "string" || !raw.trim()) return "";
    const value = parseAmount(raw, { decimals, allowZero: true });
    return value === null ? undefined : value;
  };
  const minPrice = optionalAmount("min_price");
  const threshold = optionalAmount("low_stock_threshold");
  const warranty = optionalAmount("warranty_days", 0);
  if (
    minPrice === undefined ||
    threshold === undefined ||
    warranty === undefined
  )
    return null;

  const units: { unit_id: number; factor: number }[] = [];
  for (const index of [1, 2, 3]) {
    const unit = form.get(`alt_unit_${index}`);
    if (!unit) continue;
    const unitId = smallId(unit);
    const factor = parseAmount(form.get(`alt_factor_${index}`), {
      decimals: 4,
    });
    if (!unitId || !factor || unitId === baseUnit) return null;
    units.push({ unit_id: unitId, factor });
  }

  const prices: Record<string, number | ""> = {};
  for (const [field, value] of form.entries()) {
    const match = /^price_(\d{1,5})$/.exec(field);
    if (!match || typeof value !== "string") continue;
    if (!value.trim()) {
      prices[match[1]] = "";
      continue;
    }
    const price = parseAmount(value, { allowZero: true });
    if (price === null) return null;
    prices[match[1]] = price;
  }

  return {
    id: id || null,
    name,
    sku,
    brand,
    manufacturer,
    category_id: category || null,
    base_unit_id: baseUnit,
    serialized: form.get("serialized") === "on",
    tracks_expiry: form.get("tracks_expiry") === "on",
    min_price: minPrice,
    low_stock_threshold: threshold,
    warranty_days: warranty,
    // The form sends a hidden "false" before the checkbox's "true", so read
    // every value: a ticked box means active; a new product has no field.
    active: !form.has("active") || form.getAll("active").includes("true"),
    units,
    prices,
  };
}

export async function saveProduct(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const id = form.get("id");
  const back = isUuid(id) ? productPath(id) : `${inventoryPath}/products/new`;
  const payload = productPayload(form);
  if (!payload) redirect(withStatus(back, "invalid"));
  const { data, error } = await supabase.rpc("save_product", { payload });
  if (error || typeof data !== "string") finish(back, error ?? { message: "" });
  redirect(withStatus(productPath(data), "saved"));
}

export async function createVariant(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const source = form.get("source");
  if (!isUuid(source)) redirect(withStatus(inventoryPath, "invalid"));
  const sourceLabel = optionalText(form.get("source_label"), 80);
  const label = optionalText(form.get("label"), 80);
  if (!label || sourceLabel === undefined)
    redirect(withStatus(productPath(source), "invalid"));
  const { data, error } = await supabase.rpc("create_variant", {
    source_id: source,
    source_label: sourceLabel,
    new_label: label,
  });
  if (error || typeof data !== "string")
    finish(productPath(source), error ?? { message: "" });
  redirect(withStatus(productPath(data), "saved"));
}

export async function addBarcode(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const product = form.get("product");
  if (!isUuid(product)) redirect(withStatus(inventoryPath, "invalid"));
  const unit = smallId(form.get("unit"));
  const kind = form.get("kind");
  const value = form.get("value");
  if (
    !unit ||
    typeof kind !== "string" ||
    !["primary", "manufacturer", "internal", "alias"].includes(kind) ||
    typeof value !== "string" ||
    (value.trim() && !/^[!-~]{3,64}$/.test(value.trim()))
  )
    redirect(withStatus(productPath(product), "invalid"));
  const { error } = await supabase.rpc("add_barcode", {
    target_product: product,
    target_unit: unit,
    new_value: value.trim() || null,
    new_kind: kind,
  });
  finish(productPath(product), error);
}

export async function deactivateBarcode(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const product = form.get("product");
  const barcode = form.get("barcode");
  if (!isUuid(product) || !isUuid(barcode))
    redirect(withStatus(inventoryPath, "invalid"));
  const { error } = await supabase.rpc("deactivate_barcode", {
    barcode_id: barcode,
  });
  finish(productPath(product), error);
}

// Stock ---------------------------------------------------------------------

function stockInput(form: FormData) {
  const product = form.get("product");
  const unit = form.get("unit");
  const quantity = parseAmount(form.get("quantity"), { decimals: 4 });
  const operationKey = key(form);
  if (!isUuid(product) || !quantity || !operationKey) return null;
  return {
    product,
    unit: unit ? smallId(unit) : null,
    quantity,
    key: operationKey,
    serials: parseSerials(form.get("serials")),
  };
}

export async function recordOpeningStock(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const input = stockInput(form);
  const cost = parseAmount(form.get("cost"), { decimals: 2, allowZero: true });
  const expires = form.get("expires_on");
  if (
    !input ||
    cost === null ||
    (expires &&
      (typeof expires !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(expires)))
  )
    redirect(withStatus(inventoryPath, "invalid"));
  const { error } = await supabase.rpc("record_opening_stock", {
    target_product: input.product,
    target_unit: input.unit,
    amount: input.quantity,
    cost,
    expires: expires || null,
    serials: input.serials,
    key: input.key,
  });
  finish(productPath(input.product), error, "posted");
}

export async function adjustStock(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const input = stockInput(form);
  const direction = form.get("direction");
  const reason = form.get("reason");
  const typedNote = optionalText(form.get("note"), 500);
  // «أخرى» comes with the reason typed in its own box; keep it first in the note.
  const otherReason =
    reason === "other" ? optionalText(form.get("other_reason"), 200) : null;
  const note =
    typedNote === undefined || otherReason === undefined
      ? undefined
      : [otherReason, typedNote].filter(Boolean).join(" — ").slice(0, 500) ||
        null;
  const rawCost = form.get("cost");
  const cost =
    typeof rawCost === "string" && rawCost.trim()
      ? parseAmount(rawCost, { allowZero: true })
      : null;
  if (
    !input ||
    (direction !== "in" && direction !== "out") ||
    typeof reason !== "string" ||
    note === undefined ||
    (typeof rawCost === "string" && rawCost.trim() && cost === null)
  )
    redirect(withStatus(inventoryPath, "invalid"));
  const { error } = await supabase.rpc("adjust_stock", {
    target_product: input.product,
    target_unit: input.unit,
    direction,
    amount: input.quantity,
    adjustment_reason: reason,
    note,
    cost: direction === "in" ? cost : null,
    serials: input.serials,
    key: input.key,
  });
  finish(productPath(input.product), error, "posted");
}

export async function markDamaged(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const input = stockInput(form);
  const note = optionalText(form.get("note"), 500);
  if (!input || note === undefined)
    redirect(withStatus(inventoryPath, "invalid"));
  const { error } = await supabase.rpc("mark_damaged", {
    target_product: input.product,
    target_unit: input.unit,
    amount: input.quantity,
    note,
    serials: input.serials,
    key: input.key,
  });
  finish(productPath(input.product), error, "posted");
}

export async function resolveDamaged(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const input = stockInput(form);
  const resolution = form.get("resolution");
  const note = optionalText(form.get("note"), 500);
  if (
    !input ||
    note === undefined ||
    (resolution !== "write_off" && resolution !== "restore")
  )
    redirect(withStatus(inventoryPath, "invalid"));
  const { error } = await supabase.rpc("resolve_damaged", {
    target_product: input.product,
    target_unit: input.unit,
    amount: input.quantity,
    resolution,
    note,
    serials: input.serials,
    key: input.key,
  });
  finish(productPath(input.product), error, "posted");
}

// Counts --------------------------------------------------------------------

const countsPath = `${inventoryPath}/counts`;

export async function startCount(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const scope = form.get("scope");
  const note = optionalText(form.get("note"), 500);
  const products = form.getAll("products").filter(isUuid);
  if ((scope !== "full" && scope !== "partial") || note === undefined)
    redirect(withStatus(countsPath, "invalid"));
  const { data, error } = await supabase.rpc("start_inventory_count", {
    count_scope: scope,
    products: scope === "partial" ? products : [],
    note,
  });
  if (error || typeof data !== "string")
    finish(countsPath, error ?? { message: "" });
  redirect(withStatus(`${countsPath}/${data}`, "saved"));
}

export async function recordCount(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const count = form.get("count");
  const product = form.get("product");
  const unit = form.get("unit");
  const quantity = parseAmount(form.get("quantity"), {
    decimals: 4,
    allowZero: true,
  });
  if (!isUuid(count)) redirect(withStatus(countsPath, "invalid"));
  const path = `${countsPath}/${count}`;
  if (!isUuid(product) || quantity === null)
    redirect(withStatus(path, "invalid"));
  const { error } = await supabase.rpc("record_count", {
    target_count: count,
    target_product: product,
    target_unit: unit ? smallId(unit) : null,
    amount: quantity,
  });
  // The counter stays on the same count page (often the same URL), so refresh
  // its data, and keep the status in the query before the line anchor.
  revalidatePath(path);
  redirect(
    `${withStatus(path, error ? databaseErrorCode(error) : "saved")}#line-${product}`,
  );
}

export async function approveCount(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const count = form.get("count");
  const operationKey = key(form);
  if (!isUuid(count) || !operationKey)
    redirect(withStatus(countsPath, "invalid"));
  const { error } = await supabase.rpc("approve_inventory_count", {
    target_count: count,
    key: operationKey,
  });
  finish(`${countsPath}/${count}`, error, "approved");
}

export async function cancelCount(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const count = form.get("count");
  if (!isUuid(count)) redirect(withStatus(countsPath, "invalid"));
  const { error } = await supabase.rpc("cancel_inventory_count", {
    target_count: count,
  });
  finish(`${countsPath}/${count}`, error, "cancelled");
}

// Opening stock import --------------------------------------------------------

const openingPath = `${inventoryPath}/opening`;

export async function importOpeningStock(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const file = form.get("file");
  const operationKey = key(form);
  if (!(file instanceof File) || !operationKey)
    redirect(withStatus(openingPath, "invalid"));
  if (file.size === 0) redirect(withStatus(openingPath, "import-empty"));
  if (file.size > 5_000_000) redirect(withStatus(openingPath, "import-large"));
  const sheet = await readSpreadsheet(file);
  if (!sheet) redirect(withStatus(openingPath, "import-format"));

  const [units, lists, products, categories] = await Promise.all([
    supabase.from("units").select("id, name, code").eq("active", true),
    supabase.from("price_lists").select("id, name, code").eq("active", true),
    supabase.from("products").select("id, sku"),
    supabase.from("categories").select("id, name").eq("active", true),
  ]);
  if (units.error || lists.error || products.error || categories.error)
    redirect(withStatus(openingPath, "failed"));

  const result = importRows(sheet, {
    units: units.data ?? [],
    priceLists: lists.data ?? [],
    products: products.data ?? [],
    categories: categories.data ?? [],
  });
  if ("error" in result) {
    redirect(
      `${openingPath}?status=import-row&row=${result.row}&problem=${result.error}`,
    );
  }
  const { error } = await supabase.rpc("import_opening_stock", {
    rows: result.rows,
    key: operationKey,
  });
  if (error) {
    const row = /row (\d+)/.exec(
      (error as { details?: string }).details ?? "",
    )?.[1];
    if (row) {
      redirect(
        `${openingPath}?status=import-row&row=${row}&problem=${databaseErrorCode(error)}`,
      );
    }
    finish(openingPath, error);
  }
  redirect(withStatus(openingPath, "imported"));
}
