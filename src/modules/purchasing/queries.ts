import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { productTitle } from "@/modules/inventory/queries";

export type Supplier = {
  id: string;
  name: string;
  company: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  active: boolean;
  created_at: string;
};

export type SupplierBalance = {
  supplier_id: string;
  payable: number;
  credit: number;
};

/** A product as the purchase line editor needs it. */
export type PickerProduct = {
  id: string;
  title: string;
  sku: string;
  serialized: boolean;
  tracksExpiry: boolean;
  baseUnitId: number;
  units: { id: number; name: string; factor: number }[];
};

export const supplierColumns =
  "id, name, company, phone, address, notes, active, created_at";

function data<T>(result: { data: T | null; error: unknown }, what: string): T {
  if (result.error)
    throw new Error(`Unable to load ${what}`, { cause: result.error });
  return result.data as T;
}

export async function loadSuppliers(supabase: SupabaseClient) {
  const [suppliers, balances] = await Promise.all([
    supabase.from("suppliers").select(supplierColumns).order("name"),
    supabase.rpc("supplier_balances", { as_of: null }),
  ]);
  const balanceMap = new Map(
    data<SupplierBalance[]>(balances, "supplier balances").map((entry) => [
      entry.supplier_id,
      entry,
    ]),
  );
  return {
    suppliers: data<Supplier[]>(suppliers, "suppliers"),
    balances: balanceMap,
  };
}

export async function loadPickerProducts(
  supabase: SupabaseClient,
): Promise<PickerProduct[]> {
  const [products, productUnits, units] = await Promise.all([
    supabase
      .from("products")
      .select(
        "id, sku, name, variant_label, base_unit_id, serialized, tracks_expiry",
      )
      .eq("active", true)
      .order("name"),
    supabase.from("product_units").select("product_id, unit_id, factor"),
    supabase.from("units").select("id, name"),
  ]);
  const unitNames = new Map(
    data<{ id: number; name: string }[]>(units, "units").map((unit) => [
      unit.id,
      unit.name,
    ]),
  );
  const byProduct = Map.groupBy(
    data<{ product_id: string; unit_id: number; factor: number }[]>(
      productUnits,
      "product units",
    ),
    (entry) => entry.product_id,
  );
  return data<
    {
      id: string;
      sku: string;
      name: string;
      variant_label: string | null;
      base_unit_id: number;
      serialized: boolean;
      tracks_expiry: boolean;
    }[]
  >(products, "products").map((product) => ({
    id: product.id,
    title: productTitle(product),
    sku: product.sku,
    serialized: product.serialized,
    tracksExpiry: product.tracks_expiry,
    baseUnitId: product.base_unit_id,
    units: (byProduct.get(product.id) ?? [])
      .map((entry) => ({
        id: entry.unit_id,
        name: unitNames.get(entry.unit_id) ?? "",
        factor: Number(entry.factor),
      }))
      .sort((a, b) => a.factor - b.factor),
  }));
}

export async function loadUnits(supabase: SupabaseClient) {
  return data<{ id: number; name: string; fractional: boolean }[]>(
    await supabase
      .from("units")
      .select("id, name, fractional")
      .eq("active", true)
      .order("id"),
    "units",
  );
}

export { data as requireData };
