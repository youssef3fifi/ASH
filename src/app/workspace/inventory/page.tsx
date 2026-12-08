import { PackagePlus, Search, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireEmployee } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import {
  formatMoney,
  formatQuantity,
  inventoryMessage,
} from "@/modules/inventory/labels";
import { normalizeDigits } from "@/modules/inventory/parse";
import {
  categoryLabels,
  loadCatalogReferences,
  loadStockLevels,
  productColumns,
  productTitle,
  type Barcode as BarcodeRow,
  type Product,
  type ProductPrice,
} from "@/modules/inventory/queries";

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    q?: string;
    category?: string;
    view?: string;
  }>;
}) {
  const { supabase, employee } = await requireEmployee();
  const [params, permissions, references, levels, products, prices, barcodes] =
    await Promise.all([
      searchParams,
      grantedPermissions(supabase, employee),
      loadCatalogReferences(supabase),
      loadStockLevels(supabase),
      supabase
        .from("products")
        .select(productColumns)
        .order("name")
        .returns<Product[]>(),
      supabase
        .from("product_prices")
        .select("product_id, price_list_id, price")
        .returns<ProductPrice[]>(),
      supabase
        .from("barcodes")
        .select("product_id, value")
        .eq("active", true)
        .returns<Pick<BarcodeRow, "product_id" | "value">[]>(),
    ]);
  if (products.error || prices.error || barcodes.error) {
    throw new Error("Unable to load inventory");
  }
  const canManage = permissions.has("inventory.manage");
  const showCosts = permissions.has("finance.read_costs");
  const message = inventoryMessage(params.status);
  const unitNames = new Map(
    references.units.map((unit) => [unit.id, unit.name]),
  );
  const categoryNames = categoryLabels(references.categories);
  const retail =
    references.priceLists.find((list) => list.code === "retail") ??
    references.priceLists[0];

  const query = normalizeDigits(params.q ?? "").toLowerCase();
  const rawQuery = (params.q ?? "").trim().toLowerCase();
  const view = params.view ?? "active";
  const barcodesByProduct = Map.groupBy(
    barcodes.data ?? [],
    (entry) => entry.product_id,
  );

  const rows = (products.data ?? [])
    .map((product) => {
      const level = levels.get(product.id);
      const available = Number(level?.available ?? 0);
      const low =
        product.low_stock_threshold !== null &&
        available <= Number(product.low_stock_threshold);
      return { product, level, available, low };
    })
    .filter(({ product, low, level }) => {
      if (view === "active" && !product.active) return false;
      if (view === "inactive" && product.active) return false;
      if (view === "low" && (!low || !product.active)) return false;
      if (view === "damaged" && !Number(level?.damaged ?? 0)) return false;
      if (params.category && product.category_id !== params.category)
        return false;
      if (!rawQuery) return true;
      const text =
        `${productTitle(product)} ${product.sku} ${product.brand ?? ""}`.toLowerCase();
      return (
        text.includes(rawQuery) ||
        (query && product.sku.toLowerCase().includes(query)) ||
        (barcodesByProduct.get(product.id) ?? []).some(
          (entry) => entry.value === (query || rawQuery),
        )
      );
    });
  const lowCount = (products.data ?? []).filter((product) => {
    const available = Number(levels.get(product.id)?.available ?? 0);
    return (
      product.active &&
      product.low_stock_threshold !== null &&
      available <= Number(product.low_stock_threshold)
    );
  }).length;
  const totalValue = showCosts
    ? [...levels.values()].reduce(
        (sum, level) => sum + Number(level.stock_value ?? 0),
        0,
      )
    : null;

  const views = [
    { value: "active", label: "الكل" },
    { value: "low", label: `قربت تخلص (${formatQuantity(lowCount)})` },
    { value: "damaged", label: "فيها تالف" },
    { value: "inactive", label: "الموقوفة" },
  ];
  const viewHref = (value: string) => {
    const next = new URLSearchParams();
    if (params.q) next.set("q", params.q);
    if (params.category) next.set("category", params.category);
    if (value !== "active") next.set("view", value);
    const text = next.toString();
    return `/workspace/inventory${text ? `?${text}` : ""}`;
  };

  return (
    <WorkspaceShell
      title="الأصناف"
      actions={
        canManage ? (
          <Link
            href="/workspace/inventory/products/new"
            className={buttonClass("primary")}
          >
            <PackagePlus aria-hidden />
            صنف جديد
          </Link>
        ) : undefined
      }
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}

      <form className="mb-3 flex flex-wrap gap-2">
        {view !== "active" && <input type="hidden" name="view" value={view} />}
        <label className="relative min-w-0 flex-1 basis-64">
          <span className="sr-only">بحث</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            name="q"
            defaultValue={params.q}
            placeholder="اسم الصنف أو الكود أو امسح الباركود"
            className="min-h-12 pr-10"
            autoFocus
          />
        </label>
        {references.categories.length > 0 && (
          <Select
            name="category"
            defaultValue={params.category ?? ""}
            aria-label="التصنيف"
            className="min-h-12"
          >
            <option value="">كل التصنيفات</option>
            {references.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {categoryNames.get(category.id)}
              </option>
            ))}
          </Select>
        )}
        <button className={buttonClass("primary", "min-h-12")}>بحث</button>
      </form>

      <nav aria-label="عرض" className="mb-4 flex flex-wrap gap-2">
        {views.map((entry) => (
          <Link
            key={entry.value}
            href={viewHref(entry.value)}
            aria-current={view === entry.value ? "page" : undefined}
            className={`inline-flex min-h-9 items-center rounded-full border px-3 text-sm font-bold ${
              view === entry.value
                ? "border-primary bg-primary text-primary-foreground"
                : entry.value === "low" && lowCount
                  ? "border-destructive/30 bg-card text-destructive"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {entry.label}
          </Link>
        ))}
        {showCosts && totalValue !== null && (
          <span className="ms-auto self-center text-sm text-muted-foreground">
            قيمة المخزون: <strong>{formatMoney(totalValue)}</strong>
          </span>
        )}
      </nav>

      <ul className="grid gap-2">
        {rows.map(({ product, level, available, low }) => {
          const price = (prices.data ?? []).find(
            (entry) =>
              entry.product_id === product.id &&
              entry.price_list_id === retail?.id,
          );
          const unit = unitNames.get(product.base_unit_id);
          const damaged = Number(level?.damaged ?? 0);
          return (
            <li key={product.id}>
              <Link
                href={`/workspace/inventory/products/${product.id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-border bg-card p-4 shadow-sm transition hover:border-primary/40 hover:shadow-md"
              >
                <span className="min-w-0 flex-1 basis-56">
                  <span className="block font-bold text-primary">
                    {productTitle(product)}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="font-mono" dir="ltr">
                      {product.sku}
                    </span>
                    {product.category_id && (
                      <Badge>{categoryNames.get(product.category_id)}</Badge>
                    )}
                    {!product.active && <Badge tone="danger">موقوف</Badge>}
                    {damaged > 0 && (
                      <Badge tone="danger">
                        تالف {formatQuantity(damaged)}
                      </Badge>
                    )}
                  </span>
                </span>
                <span className="text-end">
                  <span
                    className={`block text-lg font-extrabold ${low ? "text-destructive" : ""}`}
                  >
                    {formatQuantity(available)} {unit}
                  </span>
                  {low ? (
                    <span className="inline-flex items-center gap-1 text-xs text-destructive">
                      <TriangleAlert aria-hidden className="size-3.5" />
                      قرب يخلص
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">متاح</span>
                  )}
                </span>
                <span className="w-28 text-end">
                  <span className="block font-bold">
                    {price ? formatMoney(price.price) : "—"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    سعر {retail?.name}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
        {!rows.length && (
          <li className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
            {rawQuery || params.category || view !== "active"
              ? "مفيش أصناف مطابقة."
              : "مفيش أصناف لسه."}
            {canManage && !rawQuery && view === "active" && (
              <div className="mt-4">
                <Link
                  href="/workspace/inventory/products/new"
                  className={buttonClass("primary")}
                >
                  <PackagePlus aria-hidden />
                  أضف أول صنف
                </Link>
              </div>
            )}
          </li>
        )}
      </ul>
    </WorkspaceShell>
  );
}
