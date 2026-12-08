import { ClipboardCheck } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireEmployee, roleLabels } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import {
  approveCount,
  cancelCount,
  recordCount,
} from "@/modules/inventory/actions";
import { countStatus, type InventoryCount } from "@/modules/inventory/counts";
import { formatQuantity, inventoryMessage } from "@/modules/inventory/labels";
import { isUuid } from "@/modules/inventory/parse";
import {
  loadCatalogReferences,
  productTitle,
  type Product,
  type ProductUnit,
} from "@/modules/inventory/queries";

type Line = {
  product_id: string;
  open: boolean;
  start_quantity: number;
  counted_quantity: number | null;
  expected_quantity: number | null;
  counted_at: string | null;
  applied_difference: number | null;
};

export default async function CountPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const [{ id }, { status }] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const { supabase, employee } = await requireEmployee();
  const permissions = await grantedPermissions(supabase, employee);
  const canCount = permissions.has("inventory.adjust");
  const isAdmin = employee.role === "admin";
  if (!canCount && !isAdmin) redirect("/workspace/inventory");

  const [references, count, lines] = await Promise.all([
    loadCatalogReferences(supabase),
    supabase
      .from("inventory_counts")
      .select("id, scope, status, note, started_at, closed_at, started_by")
      .eq("id", id)
      .maybeSingle<InventoryCount>(),
    supabase
      .from("inventory_count_lines")
      .select(
        "product_id, open, start_quantity, counted_quantity, expected_quantity, counted_at, applied_difference",
      )
      .eq("count_id", id)
      .returns<Line[]>(),
  ]);
  if (count.error || lines.error) throw new Error("Unable to load count");
  if (!count.data) notFound();
  const productIds = (lines.data ?? []).map((line) => line.product_id);
  const [products, productUnits] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, variant_label, sku, base_unit_id")
      .in("id", productIds)
      .returns<
        Pick<
          Product,
          "id" | "name" | "variant_label" | "sku" | "base_unit_id"
        >[]
      >(),
    supabase
      .from("product_units")
      .select("product_id, unit_id, factor")
      .in("product_id", productIds)
      .returns<ProductUnit[]>(),
  ]);
  if (products.error || productUnits.error)
    throw new Error("Unable to load count products");

  const current = count.data;
  const open = current.status === "open";
  const productById = new Map(
    (products.data ?? []).map((product) => [product.id, product]),
  );
  const unitName = (unitId: number) =>
    references.units.find((unit) => unit.id === unitId)?.name ?? "";
  const rows = (lines.data ?? [])
    .map((line) => ({ line, product: productById.get(line.product_id) }))
    .filter(
      (row): row is { line: Line; product: NonNullable<typeof row.product> } =>
        Boolean(row.product),
    )
    .sort((a, b) =>
      productTitle(a.product).localeCompare(productTitle(b.product), "ar"),
    );
  const counted = rows.filter(({ line }) => line.counted_quantity !== null);
  const differences = counted.filter(
    ({ line }) =>
      Number(line.counted_quantity) !== Number(line.expected_quantity),
  );
  const message = inventoryMessage(status);
  const status_ = countStatus[current.status];

  return (
    <WorkspaceShell
      title={current.scope === "full" ? "جرد كامل" : "جرد جزئي"}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={status_.tone}>{status_.label}</Badge>
          {current.note}
        </span>
      }
      icon={ClipboardCheck}
      user={{ name: employee.display_name, role: roleLabels[employee.role] }}
      back={{ href: "/workspace/inventory/counts", label: "كل عمليات الجرد" }}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <dl className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <dt className="text-sm text-muted-foreground">أصناف الجرد</dt>
          <dd className="text-2xl font-extrabold">
            {formatQuantity(rows.length)}
          </dd>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <dt className="text-sm text-muted-foreground">اتعدت</dt>
          <dd className="text-2xl font-extrabold">
            {formatQuantity(counted.length)}
          </dd>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <dt className="text-sm text-muted-foreground">فيها فرق</dt>
          <dd
            className={`text-2xl font-extrabold ${differences.length ? "text-destructive" : ""}`}
          >
            {formatQuantity(differences.length)}
          </dd>
        </div>
      </dl>

      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
        <table className="w-full min-w-[52rem] text-sm">
          <thead className="bg-surface text-muted-foreground">
            <tr>
              <th className="p-3 text-start">الصنف</th>
              <th className="p-3 text-start">الرصيد عند البدء</th>
              <th className="p-3 text-start">اتباع/اتحرك قبل العد</th>
              <th className="p-3 text-start">المفروض وقت العد</th>
              <th className="p-3 text-start">المعدود</th>
              <th className="p-3 text-start">الفرق</th>
              {open && canCount && (
                <th className="p-3 text-start">تسجيل العد</th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ line, product }) => {
              const base = unitName(product.base_unit_id);
              const done = line.counted_quantity !== null;
              const difference = done
                ? Number(line.counted_quantity) - Number(line.expected_quantity)
                : null;
              const units = (productUnits.data ?? []).filter(
                (entry) => entry.product_id === product.id,
              );
              return (
                <tr
                  key={product.id}
                  id={`line-${product.id}`}
                  className="border-t border-border"
                >
                  <td className="p-3">
                    <Link
                      href={`/workspace/inventory/products/${product.id}`}
                      className="font-bold text-primary hover:underline"
                    >
                      {productTitle(product)}
                    </Link>
                    <div
                      className="font-mono text-xs text-muted-foreground"
                      dir="ltr"
                    >
                      {product.sku}
                    </div>
                  </td>
                  <td className="p-3">
                    {formatQuantity(line.start_quantity)} {base}
                  </td>
                  <td className="p-3">
                    {done
                      ? formatQuantity(
                          Number(line.start_quantity) -
                            Number(line.expected_quantity),
                        )
                      : "—"}
                  </td>
                  <td className="p-3">
                    {done
                      ? `${formatQuantity(line.expected_quantity)} ${base}`
                      : "—"}
                  </td>
                  <td className="p-3 font-bold">
                    {done
                      ? `${formatQuantity(line.counted_quantity)} ${base}`
                      : "—"}
                  </td>
                  <td className="p-3">
                    {difference === null ? (
                      "—"
                    ) : difference === 0 ? (
                      <Badge tone="success">مطابق</Badge>
                    ) : (
                      <Badge tone={difference < 0 ? "danger" : "accent"}>
                        {difference > 0 ? "زيادة " : "عجز "}
                        {formatQuantity(Math.abs(difference))}
                      </Badge>
                    )}
                    {line.applied_difference !== null &&
                      Number(line.applied_difference) !== 0 && (
                        <span className="ms-1 text-xs text-muted-foreground">
                          اتسوّى
                        </span>
                      )}
                  </td>
                  {open && canCount && (
                    <td className="p-3">
                      <form action={recordCount} className="flex gap-2">
                        <input type="hidden" name="count" value={current.id} />
                        <input
                          type="hidden"
                          name="product"
                          value={product.id}
                        />
                        <Input
                          name="quantity"
                          inputMode="decimal"
                          dir="ltr"
                          required
                          className="min-h-10 w-24"
                          aria-label="الكمية المعدودة"
                        />
                        <Select
                          name="unit"
                          defaultValue={product.base_unit_id}
                          className="min-h-10"
                          aria-label="الوحدة"
                        >
                          {units.map((entry) => (
                            <option key={entry.unit_id} value={entry.unit_id}>
                              {unitName(entry.unit_id)}
                            </option>
                          ))}
                        </Select>
                        <SubmitButton
                          variant="secondary"
                          className="min-h-10 text-sm"
                          pendingText="…"
                        >
                          {done ? "تعديل" : "حفظ"}
                        </SubmitButton>
                      </form>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {isAdmin ? (
            <form action={approveCount}>
              <input type="hidden" name="count" value={current.id} />
              <input type="hidden" name="key" value={crypto.randomUUID()} />
              <SubmitButton pendingText="جاري الاعتماد…">
                اعتماد الجرد وتسوية {formatQuantity(differences.length)} فرق
              </SubmitButton>
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">
              بعد ما تخلص العد، المدير بيراجع الفروق ويعتمدها.
            </p>
          )}
          {(isAdmin || current.started_by === employee.id) && (
            <form action={cancelCount}>
              <input type="hidden" name="count" value={current.id} />
              <SubmitButton variant="danger" pendingText="…">
                إلغاء الجرد
              </SubmitButton>
            </form>
          )}
          {counted.length < rows.length && (
            <p className="w-full text-sm text-muted-foreground">
              الأصناف اللي متعدتش مش هتتغير عند الاعتماد.
            </p>
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}
