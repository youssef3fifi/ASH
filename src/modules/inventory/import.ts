import { normalizeDigits, parseAmount } from "./parse";
import { readCsv, readXlsx } from "./xlsx";

export const maxImportRows = 2000;

export async function readSpreadsheet(file: File) {
  const data = Buffer.from(await file.arrayBuffer());
  const name = file.name.toLowerCase();
  try {
    if (name.endsWith(".xlsx")) return readXlsx(data);
    if (name.endsWith(".csv")) return readCsv(data.toString("utf8"));
  } catch {
    return null;
  }
  return null;
}

/** Column headings ASH's template uses; English names are accepted too. */
export const importColumns = {
  sku: ["الكود", "كود الصنف", "sku"],
  name: ["الاسم", "اسم الصنف", "name"],
  unit: ["الوحدة", "unit"],
  quantity: ["الكمية", "quantity"],
  cost: ["التكلفة", "تكلفة الوحدة", "cost"],
  category: ["التصنيف", "category"],
  minPrice: ["الحد الأدنى", "الحد الادنى", "min price"],
} as const;

type Reference = { id: string | number; name: string; code?: string | null };

export type ImportProblem =
  | "header"
  | "name"
  | "unit"
  | "quantity"
  | "cost"
  | "price"
  | "category"
  | "large";

export type ImportRow = {
  row: number;
  product_id?: string;
  product?: Record<string, unknown>;
  unit_id: number | null;
  quantity: number;
  unit_cost: number;
};

function headingKey(value: string) {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

export function importRows(
  sheet: string[][],
  references: {
    units: Reference[];
    priceLists: Reference[];
    products: { id: string; sku: string }[];
    categories: Reference[];
  },
): { rows: ImportRow[] } | { error: ImportProblem; row: number } {
  const headerIndex = sheet.findIndex((row) =>
    row.some((cell) => cell?.trim()),
  );
  if (headerIndex < 0) return { error: "header", row: 1 };
  const header = sheet[headerIndex].map((cell) => headingKey(cell ?? ""));
  const column = (names: readonly string[]) =>
    header.findIndex((cell) => names.some((name) => headingKey(name) === cell));
  const columns = Object.fromEntries(
    Object.entries(importColumns).map(([field, names]) => [
      field,
      column(names),
    ]),
  ) as Record<keyof typeof importColumns, number>;
  if (
    columns.quantity < 0 ||
    columns.cost < 0 ||
    (columns.sku < 0 && columns.name < 0)
  ) {
    return { error: "header", row: headerIndex + 1 };
  }
  const priceColumns = references.priceLists
    .map((list) => ({
      id: String(list.id),
      index: header.findIndex(
        (cell) =>
          cell === headingKey(list.name) ||
          cell === headingKey(`سعر ${list.name}`),
      ),
    }))
    .filter((entry) => entry.index >= 0);

  const byName = (list: Reference[], value: string) => {
    const wanted = headingKey(value);
    return list.find(
      (entry) =>
        headingKey(entry.name) === wanted ||
        (entry.code ?? "").toLowerCase() === wanted,
    );
  };
  const skus = new Map(
    references.products.map((item) => [item.sku.toUpperCase(), item.id]),
  );

  const rows: ImportRow[] = [];
  for (let index = headerIndex + 1; index < sheet.length; index++) {
    const cells = sheet[index] ?? [];
    const cell = (position: number) =>
      position >= 0 ? (cells[position] ?? "").trim() : "";
    if (!cells.some((value) => value?.trim())) continue;
    const rowNumber = index + 1;
    if (rows.length >= maxImportRows) return { error: "large", row: rowNumber };

    const quantity = parseAmount(cell(columns.quantity), { decimals: 4 });
    if (!quantity) return { error: "quantity", row: rowNumber };
    const cost = parseAmount(cell(columns.cost), { allowZero: true });
    if (cost === null) return { error: "cost", row: rowNumber };
    const unitText = cell(columns.unit);
    const unit = unitText ? byName(references.units, unitText) : undefined;
    if (unitText && !unit) return { error: "unit", row: rowNumber };
    const sku = normalizeDigits(cell(columns.sku)).toUpperCase();

    const existing = sku ? skus.get(sku) : undefined;
    if (existing) {
      rows.push({
        row: rowNumber,
        product_id: existing,
        unit_id: unit ? Number(unit.id) : null,
        quantity,
        unit_cost: cost,
      });
      continue;
    }

    const name = cell(columns.name);
    if (!name || name.length > 160) return { error: "name", row: rowNumber };
    if (!unit) return { error: "unit", row: rowNumber };
    if (sku && !/^[A-Z0-9][A-Z0-9._/-]{0,39}$/.test(sku))
      return { error: "name", row: rowNumber };
    const categoryText = cell(columns.category);
    const category = categoryText
      ? byName(references.categories, categoryText)
      : undefined;
    if (categoryText && !category) return { error: "category", row: rowNumber };
    const minText = cell(columns.minPrice);
    const minPrice = minText ? parseAmount(minText, { allowZero: true }) : null;
    if (minText && minPrice === null) return { error: "price", row: rowNumber };
    const prices: Record<string, number> = {};
    for (const { id, index: position } of priceColumns) {
      const text = cell(position);
      if (!text) continue;
      const price = parseAmount(text, { allowZero: true });
      if (price === null) return { error: "price", row: rowNumber };
      prices[id] = price;
    }
    rows.push({
      row: rowNumber,
      product: {
        name,
        sku: sku || null,
        base_unit_id: Number(unit.id),
        category_id: category?.id ?? null,
        min_price: minPrice ?? "",
        prices,
      },
      unit_id: Number(unit.id),
      quantity,
      unit_cost: cost,
    });
  }
  if (!rows.length) return { error: "header", row: headerIndex + 2 };
  return { rows };
}
