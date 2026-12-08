import {
  Barcode,
  ClipboardCheck,
  PackageOpen,
  PackagePlus,
  Search,
  Settings2,
  TriangleAlert,
  Warehouse,
} from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireEmployee, roleLabels } from "@/lib/employee-session";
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
  const canAdjust =
    permissions.has("inventory.adjust") || employee.role === "admin";
  const canPrint = permissions.has("inventory.print_labels");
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

  const actions = [
    canManage && {
      href: "/workspace/inventory/products/new",
      label: "صنف جديد",
      icon: PackagePlus,
      primary: true,
    },
    canManage && {
      href: "/workspace/inventory/opening",
      label: "رصيد أول المدة",
      icon: PackageOpen,
    },
    canAdjust && {
      href: "/workspace/inventory/counts",
      label: "الجرد",
      icon: ClipboardCheck,
    },
    canPrint && {
      href: "/workspace/inventory/labels",
      label: "طباعة باركود",
      icon: Barcode,
    },
    canManage && {
      href: "/workspace/inventory/settings",
      label: "التصنيفات والوحدات",
      icon: Settings2,
    },
  ].filter(Boolean) as {
    href: string;
    label: string;
    icon: typeof Barcode;
    primary?: boolean;
  }[];

  return (
    <WorkspaceShell
      title="المخزون والأصناف"
      description="كل الأصناف وأرصدتها المتاحة في المحل."
      icon={Warehouse}
      user={{ name: employee.display_name, role: roleLabels[employee.role] }}
      back={{ href: "/workspace", label: "العودة لمساحة العمل" }}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      {actions.length > 0 && (
        <nav aria-label="إجراءات المخزون" className="mb-6 flex flex-wrap gap-3">
          {actions.map(({ href, label, icon: Icon, primary }) => (
            <Link
              key={href}
              href={href}
              className={buttonClass(primary ? "primary" : "secondary")}
            >
              <Icon aria-hidden />
              {label}
            </Link>
          ))}
        </nav>
      )}

      <dl className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <dt className="text-sm text-muted-foreground">الأصناف النشطة</dt>
          <dd className="text-2xl font-extrabold">
            {formatQuantity(
              (products.data ?? []).filter((product) => product.active).length,
            )}
          </dd>
        </div>
        <Link
          href="/workspace/inventory?view=low"
          className="rounded-2xl border border-border bg-card p-4 shadow-sm hover:border-primary/40"
        >
          <dt className="text-sm text-muted-foreground">أصناف قربت تخلص</dt>
          <dd
            className={`text-2xl font-extrabold ${lowCount ? "text-destructive" : ""}`}
          >
            {formatQuantity(lowCount)}
          </dd>
        </Link>
        {totalValue !== null && (
          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            <dt className="text-sm text-muted-foreground">
              قيمة المخزون المتاح (بالتكلفة)
            </dt>
            <dd className="text-2xl font-extrabold">
              {formatMoney(totalValue)}
            </dd>
          </div>
        )}
      </dl>

      <form className="mb-4 grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:grid-cols-[minmax(0,1fr)_14rem_12rem_auto]">
        <label className="relative block">
          <span className="sr-only">بحث</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            name="q"
            defaultValue={params.q}
            placeholder="اسم الصنف أو الكود أو امسح الباركود"
            className="min-h-11 pr-10"
            autoFocus
          />
        </label>
        <Select
          name="category"
          defaultValue={params.category ?? ""}
          aria-label="التصنيف"
        >
          <option value="">كل التصنيفات</option>
          {references.categories.map((category) => (
            <option key={category.id} value={category.id}>
              {categoryNames.get(category.id)}
            </option>
          ))}
        </Select>
        <Select name="view" defaultValue={view} aria-label="العرض">
          <option value="active">الأصناف النشطة</option>
          <option value="low">قربت تخلص</option>
          <option value="damaged">فيها تالف</option>
          <option value="inactive">الموقوفة</option>
          <option value="all">الكل</option>
        </Select>
        <button className={buttonClass("primary")}>بحث</button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
        <table className="w-full min-w-[42rem] text-sm">
          <thead className="bg-surface text-muted-foreground">
            <tr>
              <th className="p-3 text-start font-bold">الصنف</th>
              <th className="p-3 text-start font-bold">الكود</th>
              <th className="p-3 text-start font-bold">المتاح</th>
              <th className="p-3 text-start font-bold">تالف</th>
              <th className="p-3 text-start font-bold">سعر {retail?.name}</th>
              {showCosts && (
                <th className="p-3 text-start font-bold">القيمة</th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ product, level, available, low }) => {
              const price = (prices.data ?? []).find(
                (entry) =>
                  entry.product_id === product.id &&
                  entry.price_list_id === retail?.id,
              );
              const unit = unitNames.get(product.base_unit_id);
              return (
                <tr key={product.id} className="border-t border-border">
                  <td className="p-3">
                    <Link
                      href={`/workspace/inventory/products/${product.id}`}
                      className="font-bold text-primary hover:underline"
                    >
                      {productTitle(product)}
                    </Link>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {product.category_id && (
                        <Badge>{categoryNames.get(product.category_id)}</Badge>
                      )}
                      {!product.active && <Badge tone="danger">موقوف</Badge>}
                      {product.serialized && <Badge tone="info">سيريال</Badge>}
                    </div>
                  </td>
                  <td className="p-3 font-mono" dir="ltr">
                    {product.sku}
                  </td>
                  <td className="p-3">
                    <span
                      className={
                        low ? "font-bold text-destructive" : "font-bold"
                      }
                    >
                      {formatQuantity(available)} {unit}
                    </span>
                    {low && (
                      <span className="ms-2 inline-flex items-center gap-1 text-xs text-destructive">
                        <TriangleAlert aria-hidden className="size-3.5" /> قرب
                        يخلص
                      </span>
                    )}
                  </td>
                  <td className="p-3">
                    {Number(level?.damaged ?? 0)
                      ? formatQuantity(level?.damaged)
                      : "—"}
                  </td>
                  <td className="p-3">
                    {price ? formatMoney(price.price) : "—"}
                  </td>
                  {showCosts && (
                    <td className="p-3">{formatMoney(level?.stock_value)}</td>
                  )}
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td
                  colSpan={showCosts ? 6 : 5}
                  className="p-6 text-center text-muted-foreground"
                >
                  مفيش أصناف مطابقة.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </WorkspaceShell>
  );
}
