import {
  Barcode as BarcodeIcon,
  Boxes,
  History,
  Layers,
  Package,
  Printer,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { PageTabs, pickTab } from "@/components/page-tabs";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { BUSINESS_TIME_ZONE } from "@/lib/business-date";
import { requireEmployee } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import {
  addBarcode,
  adjustStock,
  createVariant,
  deactivateBarcode,
  markDamaged,
  recordOpeningStock,
  resolveDamaged,
} from "@/modules/inventory/actions";
import {
  adjustmentReasonLabels,
  barcodeKindLabels,
  formatMoney,
  formatQuantity,
  inventoryMessage,
  lotSourceLabels,
  movementKindLabels,
} from "@/modules/inventory/labels";
import { isUuid } from "@/modules/inventory/parse";
import { ProductForm } from "@/modules/inventory/product-form";
import {
  categoryLabels,
  loadCatalogReferences,
  productColumns,
  productTitle,
  type Barcode,
  type Product,
  type ProductPrice,
  type ProductUnit,
  type StockLevel,
  type Unit,
} from "@/modules/inventory/queries";

type Lot = {
  id: string;
  received_at: string;
  source: string;
  unit_cost: number | null;
  quantity_received: number;
  quantity_available: number;
  quantity_damaged: number;
  serial_number: string | null;
  expires_on: string | null;
};
type Movement = {
  id: number;
  occurred_at: string;
  kind: string;
  bucket: string;
  quantity: number;
  unit_cost: number | null;
  reason: string | null;
  note: string | null;
  actor_name: string | null;
  serial_number: string | null;
};
type PriceChange = {
  id: number;
  price_list_id: number | null;
  previous_price: number | null;
  new_price: number | null;
  changed_at: string;
};

const dateTime = new Intl.DateTimeFormat("ar-EG", {
  timeZone: BUSINESS_TIME_ZONE,
  dateStyle: "medium",
  timeStyle: "short",
});

function Panel({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof Package;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
        <Icon aria-hidden className="size-5 text-primary" />
        {title}
      </h2>
      {children}
    </section>
  );
}

function StockForm({
  title,
  action,
  product,
  units,
  productUnits,
  submit,
  children,
  danger,
}: {
  title: string;
  action: (form: FormData) => Promise<void>;
  product: Product;
  units: Unit[];
  productUnits: ProductUnit[];
  submit: string;
  children?: ReactNode;
  danger?: boolean;
}) {
  return (
    <details className="group rounded-xl border border-border">
      <summary className="cursor-pointer list-none p-4 font-bold group-open:border-b group-open:border-border">
        {title}
      </summary>
      <form action={action} className="grid gap-3 p-4 sm:grid-cols-2">
        <input type="hidden" name="product" value={product.id} />
        <input type="hidden" name="key" value={crypto.randomUUID()} />
        <label className="grid gap-1.5">
          <span className="text-sm font-bold">الكمية</span>
          <Input name="quantity" inputMode="decimal" dir="ltr" required />
        </label>
        <label className="grid gap-1.5">
          <span className="text-sm font-bold">الوحدة</span>
          <Select
            name="unit"
            defaultValue={product.base_unit_id}
            className="min-h-12 w-full"
          >
            {productUnits.map((entry) => (
              <option key={entry.unit_id} value={entry.unit_id}>
                {units.find((unit) => unit.id === entry.unit_id)?.name}
                {entry.unit_id !== product.base_unit_id
                  ? ` (${formatQuantity(entry.factor)})`
                  : ""}
              </option>
            ))}
          </Select>
        </label>
        {children}
        {product.serialized && (
          <label className="grid gap-1.5 sm:col-span-2">
            <span className="text-sm font-bold">
              السيريالات (سيريال في كل سطر، بعدد الكمية)
            </span>
            <textarea
              name="serials"
              dir="ltr"
              rows={3}
              className="rounded-lg border border-input bg-background p-3"
              required
            />
          </label>
        )}
        <SubmitButton
          variant={danger ? "danger" : "primary"}
          className="justify-self-start sm:col-span-2"
        >
          {submit}
        </SubmitButton>
      </form>
    </details>
  );
}

export default async function ProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string; tab?: string }>;
}) {
  const [{ id }, { status, tab: requestedTab }] = await Promise.all([
    params,
    searchParams,
  ]);
  if (!isUuid(id)) notFound();
  const { supabase, employee } = await requireEmployee();
  const permissions = await grantedPermissions(supabase, employee);
  const canManage = permissions.has("inventory.manage");
  const canAdjust = permissions.has("inventory.adjust");
  const canSeeHistory = canManage || canAdjust;
  const showCosts = permissions.has("finance.read_costs");

  const [
    references,
    productResult,
    unitsResult,
    pricesResult,
    barcodesResult,
    levelsResult,
  ] = await Promise.all([
    loadCatalogReferences(supabase),
    supabase
      .from("products")
      .select(productColumns)
      .eq("id", id)
      .maybeSingle<Product>(),
    supabase
      .from("product_units")
      .select("product_id, unit_id, factor")
      .eq("product_id", id)
      .returns<ProductUnit[]>(),
    supabase
      .from("product_prices")
      .select("product_id, price_list_id, price")
      .eq("product_id", id)
      .returns<ProductPrice[]>(),
    supabase
      .from("barcodes")
      .select(
        "id, product_id, unit_id, value, kind, active, created_at, deactivated_at",
      )
      .eq("product_id", id)
      .order("active", { ascending: false })
      .order("created_at", { ascending: false })
      .returns<Barcode[]>(),
    supabase.rpc("stock_levels").eq("product_id", id),
  ]);
  if (
    productResult.error ||
    unitsResult.error ||
    pricesResult.error ||
    barcodesResult.error ||
    levelsResult.error
  ) {
    throw new Error("Unable to load product");
  }
  const product = productResult.data;
  if (!product) notFound();

  const [lots, movements, siblings, priceHistory] = await Promise.all([
    canSeeHistory ? supabase.rpc("product_lots", { target_product: id }) : null,
    canSeeHistory
      ? supabase.rpc("product_movements", { target_product: id, max_rows: 50 })
      : null,
    product.family_id
      ? supabase
          .from("products")
          .select("id, name, variant_label, sku, active")
          .eq("family_id", product.family_id)
          .neq("id", id)
          .order("variant_label")
          .returns<
            Pick<Product, "id" | "name" | "variant_label" | "sku" | "active">[]
          >()
      : null,
    canManage
      ? supabase
          .from("product_price_history")
          .select("id, price_list_id, previous_price, new_price, changed_at")
          .eq("product_id", id)
          .order("changed_at", { ascending: false })
          .limit(20)
          .returns<PriceChange[]>()
      : null,
  ]);

  const units = references.units;
  const productUnits = unitsResult.data ?? [];
  const unitName = (unitId: number) =>
    units.find((unit) => unit.id === unitId)?.name ?? "";
  const baseUnit = unitName(product.base_unit_id);
  const level = (levelsResult.data as StockLevel[] | null)?.[0];
  const lotRows = (lots?.data ?? []) as Lot[];
  const movementRows = (movements?.data ?? []) as Movement[];
  const available = Number(level?.available ?? 0);
  const damaged = Number(level?.damaged ?? 0);
  const hasStock = movementRows.length > 0 || available > 0 || damaged > 0;
  const message = inventoryMessage(status);
  const listName = (listId: number | null) =>
    listId === null
      ? "الحد الأدنى"
      : (references.priceLists.find((list) => list.id === listId)?.name ?? "");

  const tabs = [
    { value: "info", label: "البيانات والأسعار" },
    ...(canManage || canAdjust
      ? [{ value: "stock", label: "تعديل الرصيد" }]
      : []),
    { value: "codes", label: "الباركود والأنواع" },
    ...(canSeeHistory ? [{ value: "history", label: "السجل" }] : []),
  ];
  const tab = pickTab(
    requestedTab,
    tabs.map((entry) => entry.value),
  );

  return (
    <WorkspaceShell
      title={productTitle(product)}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono" dir="ltr">
            {product.sku}
          </span>
          {!product.active && <Badge tone="danger">موقوف</Badge>}
          {product.serialized && <Badge tone="info">سيريال</Badge>}
        </span>
      }
      back={{ href: "/workspace/inventory", label: "الأصناف" }}
      actions={
        permissions.has("inventory.print_labels") ? (
          <Link
            href={`/workspace/inventory/labels?product=${product.id}`}
            className={buttonClass("secondary")}
          >
            <Printer aria-hidden />
            طباعة باركود
          </Link>
        ) : undefined
      }
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}

      <dl className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <dt className="text-sm text-muted-foreground">المتاح للبيع</dt>
          <dd className="text-2xl font-extrabold">
            {formatQuantity(available)} {baseUnit}
          </dd>
          {productUnits
            .filter((entry) => entry.unit_id !== product.base_unit_id)
            .map((entry) => (
              <p key={entry.unit_id} className="text-sm text-muted-foreground">
                = {formatQuantity(available / Number(entry.factor))}{" "}
                {unitName(entry.unit_id)}
              </p>
            ))}
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <dt className="text-sm text-muted-foreground">تالف (غير متاح)</dt>
          <dd className="text-2xl font-extrabold">
            {formatQuantity(damaged)} {baseUnit}
          </dd>
        </div>
        {showCosts && (
          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            <dt className="text-sm text-muted-foreground">
              قيمة المتاح بالتكلفة
            </dt>
            <dd className="text-2xl font-extrabold">
              {formatMoney(level?.stock_value)}
            </dd>
          </div>
        )}
      </dl>

      <PageTabs
        tabs={tabs}
        active={tab}
        basePath={`/workspace/inventory/products/${product.id}`}
        label="أقسام الصنف"
      />

      {tab === "info" && (
        <div className="grid gap-6">
          {canManage ? (
            <ProductForm
              product={product}
              units={units}
              productUnits={productUnits}
              priceLists={references.priceLists}
              prices={pricesResult.data ?? []}
              categories={references.categories}
              categoryNames={categoryLabels(references.categories)}
              hasStock={hasStock}
            />
          ) : (
            <Panel title="الأسعار" icon={Package}>
              <dl className="grid gap-2">
                {references.priceLists.map((list) => {
                  const price = pricesResult.data?.find(
                    (entry) => entry.price_list_id === list.id,
                  );
                  return (
                    <div key={list.id} className="flex justify-between">
                      <dt>{list.name}</dt>
                      <dd className="font-bold">
                        {price
                          ? `${formatMoney(price.price)} / ${baseUnit}`
                          : "—"}
                      </dd>
                    </div>
                  );
                })}
                <div className="flex justify-between">
                  <dt>الحد الأدنى</dt>
                  <dd className="font-bold">
                    {product.min_price !== null
                      ? formatMoney(product.min_price)
                      : "—"}
                  </dd>
                </div>
              </dl>
            </Panel>
          )}
        </div>
      )}

      {tab === "stock" && (
        <div className="grid max-w-2xl gap-6">
          <Panel title="حركة المخزون" icon={Boxes}>
            <div className="grid gap-3">
              {canManage && (
                <StockForm
                  title="تسجيل رصيد أول المدة"
                  action={recordOpeningStock}
                  product={product}
                  units={units}
                  productUnits={productUnits}
                  submit="تسجيل الرصيد"
                >
                  <label className="grid gap-1.5">
                    <span className="text-sm font-bold">
                      تكلفة الوحدة المختارة
                    </span>
                    <Input name="cost" inputMode="decimal" dir="ltr" required />
                  </label>
                  {product.tracks_expiry && (
                    <label className="grid gap-1.5">
                      <span className="text-sm font-bold">تاريخ الصلاحية</span>
                      <Input name="expires_on" type="date" dir="ltr" />
                    </label>
                  )}
                  <p className="text-xs text-muted-foreground sm:col-span-2">
                    رصيد أول المدة مبيتسجلش كمشتريات ولا بيعمل مديونية لمورد.
                  </p>
                </StockForm>
              )}
              {canAdjust && (
                <StockForm
                  title="تسوية يدوية"
                  action={adjustStock}
                  product={product}
                  units={units}
                  productUnits={productUnits}
                  submit="تسجيل التسوية"
                >
                  <label className="grid gap-1.5">
                    <span className="text-sm font-bold">الاتجاه</span>
                    <Select name="direction" className="min-h-12 w-full">
                      <option value="out">نقص (خصم من المتاح)</option>
                      <option value="in">زيادة (إضافة للمتاح)</option>
                    </Select>
                  </label>
                  <label className="grid gap-1.5">
                    <span className="text-sm font-bold">السبب</span>
                    <Select name="reason" className="min-h-12 w-full">
                      {Object.entries(adjustmentReasonLabels).map(
                        ([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ),
                      )}
                    </Select>
                  </label>
                  <label className="grid gap-1.5 sm:col-span-2">
                    <span className="text-sm font-bold">ملاحظة</span>
                    <Input name="note" maxLength={500} />
                  </label>
                  {showCosts && (
                    <label className="grid gap-1.5">
                      <span className="text-sm font-bold">
                        تكلفة الوحدة للزيادة (اختياري)
                      </span>
                      <Input
                        name="cost"
                        inputMode="decimal"
                        dir="ltr"
                        placeholder="آخر تكلفة"
                      />
                    </label>
                  )}
                </StockForm>
              )}
              {canAdjust && (
                <StockForm
                  title="تحويل كمية للتالف"
                  action={markDamaged}
                  product={product}
                  units={units}
                  productUnits={productUnits}
                  submit="تحويل للتالف"
                  danger
                >
                  <label className="grid gap-1.5 sm:col-span-2">
                    <span className="text-sm font-bold">وصف التلف</span>
                    <Input name="note" maxLength={500} required />
                  </label>
                </StockForm>
              )}
              {canManage && damaged > 0 && (
                <StockForm
                  title="التصرف في التالف"
                  action={resolveDamaged}
                  product={product}
                  units={units}
                  productUnits={productUnits}
                  submit="تسجيل القرار"
                >
                  <label className="grid gap-1.5">
                    <span className="text-sm font-bold">القرار</span>
                    <Select name="resolution" className="min-h-12 w-full">
                      <option value="write_off">إعدام (خروج نهائي)</option>
                      <option value="restore">رجوعه للمتاح (طلع سليم)</option>
                    </Select>
                  </label>
                  <label className="grid gap-1.5">
                    <span className="text-sm font-bold">ملاحظة</span>
                    <Input name="note" maxLength={500} required />
                  </label>
                </StockForm>
              )}
            </div>
          </Panel>
        </div>
      )}

      {tab === "codes" && (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Panel title="الباركود" icon={BarcodeIcon}>
            <ul className="mb-4 grid gap-2">
              {(barcodesResult.data ?? []).map((barcode) => (
                <li
                  key={barcode.id}
                  className={`flex flex-wrap items-center gap-2 rounded-lg border border-border p-3 ${barcode.active ? "" : "opacity-60"}`}
                >
                  <span className="font-mono font-bold" dir="ltr">
                    {barcode.value}
                  </span>
                  <Badge
                    tone={barcode.kind === "primary" ? "primary" : "neutral"}
                  >
                    {barcodeKindLabels[barcode.kind]}
                  </Badge>
                  <Badge>{unitName(barcode.unit_id)}</Badge>
                  {!barcode.active && <Badge tone="danger">موقوف</Badge>}
                  {canManage && barcode.active && (
                    <form action={deactivateBarcode} className="ms-auto">
                      <input type="hidden" name="product" value={product.id} />
                      <input type="hidden" name="barcode" value={barcode.id} />
                      <SubmitButton
                        variant="danger"
                        className="min-h-9 text-sm"
                        pendingText="…"
                      >
                        إيقاف
                      </SubmitButton>
                    </form>
                  )}
                </li>
              ))}
              {!barcodesResult.data?.length && (
                <li className="text-sm text-muted-foreground">
                  مفيش باركود للصنف ده.
                </li>
              )}
            </ul>
            {canManage && (
              <form action={addBarcode} className="grid gap-3 sm:grid-cols-3">
                <input type="hidden" name="product" value={product.id} />
                <label className="grid gap-1.5 sm:col-span-3">
                  <span className="text-sm font-bold">
                    الباركود (سيبه فاضي لتوليد باركود داخلي)
                  </span>
                  <Input
                    name="value"
                    dir="ltr"
                    maxLength={64}
                    placeholder="امسح أو اكتب الباركود"
                  />
                </label>
                <Select name="kind" aria-label="النوع" defaultValue="primary">
                  {Object.entries(barcodeKindLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
                <Select
                  name="unit"
                  aria-label="الوحدة"
                  defaultValue={product.base_unit_id}
                >
                  {productUnits.map((entry) => (
                    <option key={entry.unit_id} value={entry.unit_id}>
                      {unitName(entry.unit_id)}
                    </option>
                  ))}
                </Select>
                <SubmitButton>إضافة باركود</SubmitButton>
              </form>
            )}
          </Panel>

          <Panel title="الأنواع والمقاسات" icon={Layers}>
            {siblings?.data?.length ? (
              <ul className="mb-4 grid gap-2">
                {siblings.data.map((sibling) => (
                  <li key={sibling.id}>
                    <Link
                      href={`/workspace/inventory/products/${sibling.id}`}
                      className="font-bold text-primary hover:underline"
                    >
                      {productTitle(sibling)}
                    </Link>{" "}
                    <span
                      className="font-mono text-sm text-muted-foreground"
                      dir="ltr"
                    >
                      {sibling.sku}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mb-4 text-sm text-muted-foreground">
                الصنف ده ملوش أنواع تانية. مثال: كباس ١.٥ حصان و٣ حصان، كل نوع
                بكوده ورصيده.
              </p>
            )}
            {canManage && (
              <form
                action={createVariant}
                className="grid gap-3 sm:grid-cols-2"
              >
                <input type="hidden" name="source" value={product.id} />
                {!product.family_id && (
                  <label className="grid gap-1.5">
                    <span className="text-sm font-bold">
                      اسم نوع الصنف الحالي
                    </span>
                    <Input
                      name="source_label"
                      required
                      maxLength={80}
                      placeholder="مثال: ١.٥ حصان"
                    />
                  </label>
                )}
                <label className="grid gap-1.5">
                  <span className="text-sm font-bold">اسم النوع الجديد</span>
                  <Input
                    name="label"
                    required
                    maxLength={80}
                    placeholder="مثال: ٣ حصان"
                  />
                </label>
                <SubmitButton
                  variant="secondary"
                  className="justify-self-start sm:col-span-2"
                >
                  إضافة نوع جديد
                </SubmitButton>
              </form>
            )}
          </Panel>
        </div>
      )}

      {tab === "history" && (
        <div className="grid gap-6">
          <Panel title="آخر حركات المخزون" icon={History}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="p-2 text-start">الوقت</th>
                    <th className="p-2 text-start">الحركة</th>
                    <th className="p-2 text-start">الكمية</th>
                    <th className="p-2 text-start">السبب / الملاحظة</th>
                    <th className="p-2 text-start">الموظف</th>
                  </tr>
                </thead>
                <tbody>
                  {movementRows.map((movement) => (
                    <tr key={movement.id} className="border-t border-border">
                      <td className="p-2 whitespace-nowrap">
                        {dateTime.format(new Date(movement.occurred_at))}
                      </td>
                      <td className="p-2">
                        {movementKindLabels[movement.kind] ?? movement.kind}
                        {movement.bucket === "damaged" && (
                          <Badge tone="danger" className="ms-1">
                            تالف
                          </Badge>
                        )}
                      </td>
                      <td className="p-2 font-bold" dir="ltr">
                        {Number(movement.quantity) > 0 ? "+" : ""}
                        {formatQuantity(movement.quantity)}
                        {movement.serial_number
                          ? ` · ${movement.serial_number}`
                          : ""}
                      </td>
                      <td className="p-2">
                        {[
                          movement.reason &&
                            adjustmentReasonLabels[movement.reason],
                          movement.note,
                        ]
                          .filter(Boolean)
                          .join(" — ") || "—"}
                      </td>
                      <td className="p-2">{movement.actor_name ?? "—"}</td>
                    </tr>
                  ))}
                  {!movementRows.length && (
                    <tr>
                      <td
                        colSpan={5}
                        className="p-4 text-center text-muted-foreground"
                      >
                        مفيش حركات لسه.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel title="الكميات الموجودة حسب تاريخ الاستلام" icon={Layers}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="p-2 text-start">الاستلام</th>
                    <th className="p-2 text-start">المصدر</th>
                    <th className="p-2 text-start">متاح</th>
                    <th className="p-2 text-start">تالف</th>
                    {showCosts && (
                      <th className="p-2 text-start">تكلفة ال{baseUnit}</th>
                    )}
                    {product.serialized && (
                      <th className="p-2 text-start">السيريال</th>
                    )}
                    {product.tracks_expiry && (
                      <th className="p-2 text-start">الصلاحية</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {lotRows.map((lot) => (
                    <tr key={lot.id} className="border-t border-border">
                      <td className="p-2">
                        {dateTime.format(new Date(lot.received_at))}
                      </td>
                      <td className="p-2">
                        {lotSourceLabels[lot.source] ?? lot.source}
                      </td>
                      <td className="p-2">
                        {formatQuantity(lot.quantity_available)}
                      </td>
                      <td className="p-2">
                        {formatQuantity(lot.quantity_damaged)}
                      </td>
                      {showCosts && (
                        <td className="p-2">{formatMoney(lot.unit_cost)}</td>
                      )}
                      {product.serialized && (
                        <td className="p-2 font-mono" dir="ltr">
                          {lot.serial_number}
                        </td>
                      )}
                      {product.tracks_expiry && (
                        <td className="p-2">{lot.expires_on ?? "—"}</td>
                      )}
                    </tr>
                  ))}
                  {!lotRows.length && (
                    <tr>
                      <td
                        colSpan={7}
                        className="p-4 text-center text-muted-foreground"
                      >
                        مفيش رصيد.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
          {priceHistory?.data && priceHistory.data.length > 0 && (
            <Panel title="سجل تغيير الأسعار" icon={History}>
              <ul className="grid gap-1 text-sm">
                {priceHistory.data.map((change) => (
                  <li
                    key={change.id}
                    className="flex flex-wrap justify-between gap-2"
                  >
                    <span>
                      {listName(change.price_list_id)}:{" "}
                      {change.previous_price !== null
                        ? formatMoney(change.previous_price)
                        : "—"}{" "}
                      ←{" "}
                      {change.new_price !== null
                        ? formatMoney(change.new_price)
                        : "—"}
                    </span>
                    <span className="text-muted-foreground">
                      {dateTime.format(new Date(change.changed_at))}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}
