import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Unit = {
  id: number;
  code: string | null;
  name: string;
  fractional: boolean;
  active: boolean;
};
export type PriceList = {
  id: number;
  code: string | null;
  name: string;
  sort_order: number;
  active: boolean;
};
export type Category = {
  id: string;
  parent_id: string | null;
  name: string;
  active: boolean;
};
export type Product = {
  id: string;
  sku: string;
  name: string;
  family_id: string | null;
  variant_label: string | null;
  category_id: string | null;
  brand: string | null;
  manufacturer: string | null;
  base_unit_id: number;
  serialized: boolean;
  tracks_expiry: boolean;
  min_price: number | null;
  low_stock_threshold: number | null;
  warranty_days: number | null;
  active: boolean;
};
export type ProductUnit = {
  product_id: string;
  unit_id: number;
  factor: number;
};
export type ProductPrice = {
  product_id: string;
  price_list_id: number;
  price: number;
};
export type Barcode = {
  id: string;
  product_id: string;
  unit_id: number;
  value: string;
  kind: string;
  active: boolean;
  created_at: string;
  deactivated_at: string | null;
};
export type StockLevel = {
  product_id: string;
  available: number;
  damaged: number;
  stock_value: number | null;
  last_unit_cost: number | null;
};

export const productColumns =
  "id, sku, name, family_id, variant_label, category_id, brand, manufacturer, base_unit_id, serialized, tracks_expiry, min_price, low_stock_threshold, warranty_days, active";

function data<T>(result: { data: T | null; error: unknown }, what: string): T {
  if (result.error)
    throw new Error(`Unable to load ${what}`, { cause: result.error });
  return result.data as T;
}

export async function loadCatalogReferences(supabase: SupabaseClient) {
  const [units, lists, categories] = await Promise.all([
    supabase
      .from("units")
      .select("id, code, name, fractional, active")
      .order("id"),
    supabase
      .from("price_lists")
      .select("id, code, name, sort_order, active")
      .order("sort_order"),
    supabase
      .from("categories")
      .select("id, parent_id, name, active")
      .order("name"),
  ]);
  return {
    units: data<Unit[]>(units, "units"),
    priceLists: data<PriceList[]>(lists, "price lists"),
    categories: data<Category[]>(categories, "categories"),
  };
}

export async function loadStockLevels(supabase: SupabaseClient) {
  const levels = data<StockLevel[]>(
    await supabase.rpc("stock_levels"),
    "stock levels",
  );
  return new Map(levels.map((level) => [level.product_id, level]));
}

/** "Parent › Child" labels for category pickers. */
export function categoryLabels(categories: Category[]) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const label = (category: Category, depth = 0): string => {
    const parent = category.parent_id
      ? byId.get(category.parent_id)
      : undefined;
    return parent && depth < 6
      ? `${label(parent, depth + 1)} › ${category.name}`
      : category.name;
  };
  return new Map(categories.map((category) => [category.id, label(category)]));
}

export function productTitle(product: Pick<Product, "name" | "variant_label">) {
  return product.variant_label
    ? `${product.name} — ${product.variant_label}`
    : product.name;
}
