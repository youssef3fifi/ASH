import { Barcode as BarcodeIcon } from "lucide-react";
import { redirect } from "next/navigation";
import { buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireEmployee, roleLabels } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import { BarcodeSvg } from "@/modules/inventory/barcode-svg";
import { formatMoney } from "@/modules/inventory/labels";
import { isUuid } from "@/modules/inventory/parse";
import { PrintButton } from "@/modules/inventory/print-button";
import {
  loadCatalogReferences,
  productTitle,
  type Barcode,
  type Product,
  type ProductPrice,
  type ProductUnit,
} from "@/modules/inventory/queries";

// Common thermal label sizes in millimetres. The printer model is still an
// open question, so custom sizes are allowed.
const sizes: Record<string, { width: number; height: number; label: string }> =
  {
    "38x25": { width: 38, height: 25, label: "٣٨ × ٢٥ مم" },
    "40x30": { width: 40, height: 30, label: "٤٠ × ٣٠ مم" },
    "50x25": { width: 50, height: 25, label: "٥٠ × ٢٥ مم" },
    "50x30": { width: 50, height: 30, label: "٥٠ × ٣٠ مم" },
    "58x40": { width: 58, height: 40, label: "٥٨ × ٤٠ مم" },
  };

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function clampNumber(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
) {
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max
    ? Math.round(number)
    : fallback;
}

export default async function LabelsPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const { supabase, employee } = await requireEmployee();
  const [params, permissions] = await Promise.all([
    searchParams,
    grantedPermissions(supabase, employee),
  ]);
  if (!permissions.has("inventory.print_labels"))
    redirect("/workspace/inventory");

  const selected = [params.product ?? []].flat().filter(isUuid).slice(0, 50);
  const query = (first(params.q) ?? "").trim().toLowerCase();
  const sizeKey = first(params.size) ?? "38x25";
  const preset = sizes[sizeKey];
  const width = preset?.width ?? clampNumber(first(params.width), 38, 20, 120);
  const height =
    preset?.height ?? clampNumber(first(params.height), 25, 10, 100);
  const showPrice = first(params.show_price) === "on";

  const [references, products] = await Promise.all([
    loadCatalogReferences(supabase),
    supabase
      .from("products")
      .select("id, name, variant_label, sku, base_unit_id")
      .eq("active", true)
      .order("name")
      .returns<
        Pick<
          Product,
          "id" | "name" | "variant_label" | "sku" | "base_unit_id"
        >[]
      >(),
  ]);
  if (products.error) throw new Error("Unable to load products");
  const listId =
    Number(first(params.list)) ||
    references.priceLists.find((list) => list.code === "retail")?.id;

  const [barcodes, prices, units] = selected.length
    ? await Promise.all([
        supabase
          .from("barcodes")
          .select(
            "id, product_id, unit_id, value, kind, active, created_at, deactivated_at",
          )
          .in("product_id", selected)
          .eq("active", true)
          .returns<Barcode[]>(),
        supabase
          .from("product_prices")
          .select("product_id, price_list_id, price")
          .in("product_id", selected)
          .returns<ProductPrice[]>(),
        supabase
          .from("product_units")
          .select("product_id, unit_id, factor")
          .in("product_id", selected)
          .returns<ProductUnit[]>(),
      ])
    : [null, null, null];

  const unitName = (unitId: number) =>
    references.units.find((unit) => unit.id === unitId)?.name ?? "";
  const chosen = selected
    .map((id) => (products.data ?? []).find((product) => product.id === id))
    .filter((product): product is NonNullable<typeof product> =>
      Boolean(product),
    );
  const labels = chosen.flatMap((product) => {
    const options = (barcodes?.data ?? []).filter(
      (barcode) => barcode.product_id === product.id,
    );
    const wanted = first(params[`barcode_${product.id}`]);
    const barcode =
      options.find((option) => option.id === wanted) ??
      options.find((option) => option.kind === "primary") ??
      options[0];
    const copies = clampNumber(
      first(params[`copies_${product.id}`]),
      1,
      0,
      500,
    );
    const factor = Number(
      (units?.data ?? []).find(
        (entry) =>
          entry.product_id === product.id && entry.unit_id === barcode?.unit_id,
      )?.factor ?? 1,
    );
    const basePrice = (prices?.data ?? []).find(
      (price) =>
        price.product_id === product.id && price.price_list_id === listId,
    )?.price;
    return {
      product,
      options,
      barcode,
      copies,
      price: basePrice !== undefined ? Number(basePrice) * factor : undefined,
    };
  });
  const totalLabels = labels.reduce((sum, entry) => sum + entry.copies, 0);
  const matches = query
    ? (products.data ?? [])
        .filter((product) =>
          `${productTitle(product)} ${product.sku}`
            .toLowerCase()
            .includes(query),
        )
        .slice(0, 30)
    : [];

  return (
    <WorkspaceShell
      title="طباعة الباركود"
      description="اختار الأصناف وعدد الملصقات ومقاس الورق، وبعدين اطبع على طابعة الباركود."
      icon={BarcodeIcon}
      user={{ name: employee.display_name, role: roleLabels[employee.role] }}
      back={{ href: "/workspace/inventory", label: "العودة للمخزون" }}
    >
      <style>{`@page { size: ${width}mm ${height}mm; margin: 0; }`}</style>
      <form className="mb-6 grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm print:hidden">
        {selected.map((id) => (
          <input key={id} type="hidden" name="product" value={id} />
        ))}
        <div className="flex flex-wrap gap-3">
          <Input
            name="q"
            defaultValue={first(params.q)}
            placeholder="دور على صنف لإضافته"
            className="min-h-11 max-w-sm"
          />
          <button className={buttonClass("secondary")}>بحث</button>
        </div>
        {matches.length > 0 && (
          <ul className="grid gap-1 sm:grid-cols-2">
            {matches
              .filter((product) => !selected.includes(product.id))
              .map((product) => (
                <li key={product.id}>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="product"
                      value={product.id}
                      className="size-4 accent-primary"
                    />
                    {productTitle(product)}{" "}
                    <span className="font-mono text-muted-foreground" dir="ltr">
                      {product.sku}
                    </span>
                  </label>
                </li>
              ))}
          </ul>
        )}

        {labels.length > 0 && (
          <div className="grid gap-2">
            {labels.map(({ product, options, barcode, copies }) => (
              <div
                key={product.id}
                className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[minmax(0,1fr)_14rem_7rem] sm:items-center"
              >
                <span className="font-bold">{productTitle(product)}</span>
                {options.length ? (
                  <Select
                    name={`barcode_${product.id}`}
                    defaultValue={barcode?.id}
                    aria-label="الباركود"
                  >
                    {options.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.value} ({unitName(option.unit_id)})
                      </option>
                    ))}
                  </Select>
                ) : (
                  <span className="text-sm text-destructive">
                    ملوش باركود؛ هيتطبع الكود بس.
                  </span>
                )}
                <label className="flex items-center gap-2 text-sm">
                  عدد
                  <Input
                    name={`copies_${product.id}`}
                    defaultValue={copies}
                    inputMode="numeric"
                    dir="ltr"
                    className="min-h-10 w-20"
                  />
                </label>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1.5">
            <span className="text-sm font-bold">المقاس</span>
            <Select name="size" defaultValue={preset ? sizeKey : "custom"}>
              {Object.entries(sizes).map(([key, size]) => (
                <option key={key} value={key}>
                  {size.label}
                </option>
              ))}
              <option value="custom">مقاس آخر</option>
            </Select>
          </label>
          {!preset && (
            <>
              <label className="grid gap-1.5">
                <span className="text-sm font-bold">العرض مم</span>
                <Input
                  name="width"
                  defaultValue={width}
                  dir="ltr"
                  className="min-h-11 w-20"
                />
              </label>
              <label className="grid gap-1.5">
                <span className="text-sm font-bold">الارتفاع مم</span>
                <Input
                  name="height"
                  defaultValue={height}
                  dir="ltr"
                  className="min-h-11 w-20"
                />
              </label>
            </>
          )}
          <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
            <input
              type="checkbox"
              name="show_price"
              defaultChecked={showPrice}
              className="size-4 accent-primary"
            />
            اطبع السعر
          </label>
          <Select name="list" defaultValue={listId} aria-label="قائمة الأسعار">
            {references.priceLists.map((list) => (
              <option key={list.id} value={list.id}>
                {list.name}
              </option>
            ))}
          </Select>
          <button className={buttonClass("secondary")}>تحديث المعاينة</button>
          {totalLabels > 0 && (
            <PrintButton label={`طباعة ${totalLabels} ملصق`} />
          )}
        </div>
      </form>

      <div className="print-area flex flex-wrap gap-3" dir="rtl">
        {labels.flatMap(({ product, barcode, copies, price }) =>
          Array.from({ length: copies }, (_, index) => (
            <div
              key={`${product.id}-${index}`}
              className="print-label flex flex-col items-center justify-between overflow-hidden border border-dashed border-input bg-white px-[1.5mm] py-[1mm] text-black"
              style={{ width: `${width}mm`, height: `${height}mm` }}
            >
              <p className="w-full truncate text-center text-[2.6mm] leading-tight font-bold">
                {productTitle(product)}
              </p>
              {barcode ? (
                <BarcodeSvg value={barcode.value} className="h-[45%] w-full" />
              ) : null}
              <p
                className="flex w-full justify-between text-[2.3mm] leading-tight"
                dir="ltr"
              >
                <span className="font-mono">
                  {barcode?.value ?? product.sku}
                </span>
                {showPrice && price !== undefined && (
                  <span className="font-bold" dir="rtl">
                    {formatMoney(price)}
                  </span>
                )}
              </p>
            </div>
          )),
        )}
        {!labels.length && (
          <p className="text-muted-foreground print:hidden">
            اختار صنف عشان تشوف الملصقات.
          </p>
        )}
      </div>
    </WorkspaceShell>
  );
}
