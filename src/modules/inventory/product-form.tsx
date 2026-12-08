import { Save } from "lucide-react";
import { SubmitButton } from "@/components/submit-button";
import { Input, Select } from "@/components/ui/input";
import { saveProduct } from "@/modules/inventory/actions";
import type {
  Category,
  PriceList,
  Product,
  ProductPrice,
  ProductUnit,
  Unit,
} from "@/modules/inventory/queries";

function Labeled({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`grid content-start gap-1.5 ${className ?? ""}`}>
      <span className="text-sm font-bold">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function ProductForm({
  product,
  units,
  productUnits = [],
  priceLists,
  prices = [],
  categories,
  categoryNames,
  hasStock = false,
}: {
  product?: Product;
  units: Unit[];
  productUnits?: ProductUnit[];
  priceLists: PriceList[];
  prices?: ProductPrice[];
  categories: Category[];
  categoryNames: Map<string, string>;
  hasStock?: boolean;
}) {
  const baseUnit =
    product?.base_unit_id ?? units.find((unit) => unit.code === "piece")?.id;
  const alternates = productUnits.filter(
    (entry) => entry.unit_id !== product?.base_unit_id,
  );
  const activeUnits = units.filter((unit) => unit.active);
  const baseName =
    units.find((unit) => unit.id === baseUnit)?.name ?? "الوحدة الأساسية";

  return (
    <form action={saveProduct} className="grid gap-6">
      {product && <input type="hidden" name="id" value={product.id} />}
      <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:grid-cols-2">
        <h2 className="text-lg font-bold sm:col-span-2">بيانات الصنف</h2>
        <Labeled label="اسم الصنف" className="sm:col-span-2">
          <Input
            name="name"
            required
            maxLength={160}
            defaultValue={product?.name}
          />
        </Labeled>
        <Labeled
          label="كود الصنف (SKU)"
          hint="سيبه فاضي والنظام يعمله تلقائي زي ASH-00123."
        >
          <Input
            name="sku"
            dir="ltr"
            maxLength={40}
            pattern="[A-Za-z0-9][A-Za-z0-9._/\-]{0,39}"
            defaultValue={product?.sku}
          />
        </Labeled>
        <Labeled label="التصنيف">
          <Select
            name="category"
            defaultValue={product?.category_id ?? ""}
            className="min-h-12 w-full"
          >
            <option value="">بدون تصنيف</option>
            {categories
              .filter(
                (category) =>
                  category.active || category.id === product?.category_id,
              )
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {categoryNames.get(category.id)}
                </option>
              ))}
          </Select>
        </Labeled>
        <Labeled label="الماركة (اختياري)">
          <Input
            name="brand"
            maxLength={80}
            defaultValue={product?.brand ?? ""}
          />
        </Labeled>
        <Labeled label="الشركة المصنعة (اختياري)">
          <Input
            name="manufacturer"
            maxLength={80}
            defaultValue={product?.manufacturer ?? ""}
          />
        </Labeled>
        <Labeled
          label="الوحدة الأساسية"
          hint={
            hasStock
              ? "متقفلة لأن الصنف له حركة مخزون."
              : "المخزون والأسعار بتتحسب بالوحدة دي."
          }
        >
          {hasStock && (
            <input type="hidden" name="base_unit" value={baseUnit} />
          )}
          <Select
            name={hasStock ? undefined : "base_unit"}
            disabled={hasStock}
            defaultValue={baseUnit}
            className="min-h-12 w-full"
          >
            {activeUnits.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.name}
              </option>
            ))}
          </Select>
        </Labeled>
        <Labeled label="مدة الضمان بالأيام (اختياري)">
          <Input
            name="warranty_days"
            inputMode="numeric"
            dir="ltr"
            defaultValue={product?.warranty_days ?? ""}
          />
        </Labeled>
        <Labeled
          label="حد التنبيه بنقص المخزون (اختياري)"
          hint={`بال${baseName}.`}
        >
          <Input
            name="low_stock_threshold"
            inputMode="decimal"
            dir="ltr"
            defaultValue={product?.low_stock_threshold ?? ""}
          />
        </Labeled>
        <div className="grid content-start gap-3 pt-1">
          <label className="flex items-center gap-2 text-sm font-bold">
            {hasStock && product?.serialized && (
              <input type="hidden" name="serialized" value="on" />
            )}
            <input
              type="checkbox"
              name={hasStock ? undefined : "serialized"}
              disabled={hasStock}
              defaultChecked={product?.serialized}
              className="size-4 accent-primary"
            />
            تتبع بالسيريال (كل قطعة برقم)
          </label>
          <label className="flex items-center gap-2 text-sm font-bold">
            <input
              type="checkbox"
              name="tracks_expiry"
              defaultChecked={product?.tracks_expiry}
              className="size-4 accent-primary"
            />
            له تاريخ صلاحية
          </label>
          {product && (
            <label className="flex items-center gap-2 text-sm font-bold">
              <input type="hidden" name="active" value="false" />
              <input
                type="checkbox"
                name="active"
                value="true"
                defaultChecked={product.active}
                className="size-4 accent-primary"
              />
              صنف نشط (الصنف الموقوف ميظهرش في البيع وتاريخه محفوظ)
            </label>
          )}
        </div>
      </section>

      <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-bold">الأسعار</h2>
          <p className="text-sm text-muted-foreground">
            كل الأسعار لل{baseName} الواحد. اللفة أو العلبة بتتباع بنفس السعر
            مضروب في عدد الوحدات اللي فيها.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {priceLists
            .filter((list) => list.active)
            .map((list) => (
              <Labeled key={list.id} label={`سعر ${list.name}`}>
                <Input
                  name={`price_${list.id}`}
                  inputMode="decimal"
                  dir="ltr"
                  defaultValue={
                    prices.find((price) => price.price_list_id === list.id)
                      ?.price ?? ""
                  }
                />
              </Labeled>
            ))}
          <Labeled
            label="الحد الأدنى للبيع"
            hint="الكاشير ميقدرش يبيع بأقل منه."
          >
            <Input
              name="min_price"
              inputMode="decimal"
              dir="ltr"
              defaultValue={product?.min_price ?? ""}
            />
          </Labeled>
        </div>
      </section>

      <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-bold">وحدات بديلة (اختياري)</h2>
          <p className="text-sm text-muted-foreground">
            مثال: لفة = ١٠٠ متر. اكتب كام {baseName} في الوحدة البديلة.
          </p>
        </div>
        {[1, 2, 3].map((index) => {
          const current = alternates[index - 1];
          return (
            <div key={index} className="grid gap-3 sm:grid-cols-2">
              <Labeled label={`الوحدة البديلة ${index}`}>
                <Select
                  name={`alt_unit_${index}`}
                  defaultValue={current?.unit_id ?? ""}
                  className="min-h-12 w-full"
                >
                  <option value="">—</option>
                  {activeUnits.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name}
                    </option>
                  ))}
                </Select>
              </Labeled>
              <Labeled label={`فيها كام ${baseName}`}>
                <Input
                  name={`alt_factor_${index}`}
                  inputMode="decimal"
                  dir="ltr"
                  defaultValue={current?.factor ?? ""}
                />
              </Labeled>
            </div>
          );
        })}
      </section>

      <SubmitButton className="min-h-12 justify-self-start px-8">
        <Save aria-hidden />
        حفظ الصنف
      </SubmitButton>
    </form>
  );
}
